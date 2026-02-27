/**
 * auth.js - Handles User Authentication and Session Management using LocalStorage
 */

// Initialize DB structure if not exists
if (!localStorage.getItem('innikoDB')) {
    localStorage.setItem('innikoDB', JSON.stringify({ users: {} }));
}

let currentUser = sessionStorage.getItem('innikoCurrentUser');

// DOM Elements inside Auth Modal
const elementsAuth = {
    loginModal: document.getElementById('login-modal'),
    emailInput: document.getElementById('auth-email'),
    passwordInput: document.getElementById('auth-password'),
    loginBtn: document.getElementById('login-btn'),
    signupBtn: document.getElementById('signup-btn'),
    authError: document.getElementById('auth-error'),
    navLoginBtn: document.getElementById('nav-login-btn'),
    navLogoutBtn: document.getElementById('nav-logout-btn'),
    navTrackerBtn: document.getElementById('nav-tracker-btn'),
    userDashboard: document.getElementById('progress-tracker')
};

function getDB() {
    return JSON.parse(localStorage.getItem('innikoDB'));
}

function saveDB(db) {
    localStorage.setItem('innikoDB', JSON.stringify(db));
}

// Authentication Functions
function signUp() {
    const email = elementsAuth.emailInput.value.trim().toLowerCase();
    const password = elementsAuth.passwordInput.value;

    if (!email || !password) {
        showError("Please enter both email and password.");
        return;
    }

    const db = getDB();
    if (db.users[email]) {
        showError("User already exists. Please log in.");
        return;
    }

    // Create new user record
    db.users[email] = {
        password: password, // In a real app, hash this!
        medicalHistory: {
            conditions: "",
            improvements: ""
        },
        firstDay: new Date().toISOString().split('T')[0],
        timeline: [] // Array of session objects
    };

    saveDB(db);
    logInUser(email);
}

function logIn() {
    const email = elementsAuth.emailInput.value.trim().toLowerCase();
    const password = elementsAuth.passwordInput.value;

    if (!email || !password) {
        showError("Please enter email and password.");
        return;
    }

    const db = getDB();
    const user = db.users[email];

    if (!user || user.password !== password) {
        showError("Invalid email or password.");
        return;
    }

    logInUser(email);
}

function logInUser(email) {
    currentUser = email;
    sessionStorage.setItem('innikoCurrentUser', email);

    // Hide Modal and Update UI
    if (elementsAuth.loginModal) elementsAuth.loginModal.classList.add('hidden');
    updateNavUI();
    loadUserDashboard();
}

function logOut() {
    currentUser = null;
    sessionStorage.removeItem('innikoCurrentUser');
    updateNavUI();

    // Hide dashboard
    if (elementsAuth.userDashboard) elementsAuth.userDashboard.classList.add('hidden');

    // Also scroll home
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Reset forms
    elementsAuth.emailInput.value = '';
    elementsAuth.passwordInput.value = '';
}

function showError(msg) {
    if (!elementsAuth.authError) return;
    elementsAuth.authError.textContent = msg;
    elementsAuth.authError.classList.remove('hidden');
}

function updateNavUI() {
    if (!elementsAuth.navLoginBtn) return;

    if (currentUser) {
        elementsAuth.navLoginBtn.classList.add('hidden');
        elementsAuth.navLogoutBtn.classList.remove('hidden');
        if (elementsAuth.navTrackerBtn) elementsAuth.navTrackerBtn.classList.remove('hidden');
        if (elementsAuth.userDashboard) elementsAuth.userDashboard.classList.remove('hidden');
    } else {
        elementsAuth.navLoginBtn.classList.remove('hidden');
        elementsAuth.navLogoutBtn.classList.add('hidden');
        if (elementsAuth.navTrackerBtn) elementsAuth.navTrackerBtn.classList.add('hidden');
        if (elementsAuth.userDashboard) elementsAuth.userDashboard.classList.add('hidden');
    }
}

// Medical Dashboard Functions
function loadUserDashboard() {
    if (!currentUser) return;

    const db = getDB();
    const user = db.users[currentUser];

    // Populate Medical History Form
    document.getElementById('med-conditions').value = user.medicalHistory.conditions;
    document.getElementById('med-improvements').value = user.medicalHistory.improvements;

    // Populate Timeline and Chart
    buildTimelineAndChart(user);
}

// Chart Instance reference
let progressChartInstance = null;

function buildTimelineAndChart(user) {
    const timelineContainer = document.getElementById('timeline-container');
    if (!timelineContainer) return;

    timelineContainer.innerHTML = '';

    // 1. First Day
    addTimelineItem(timelineContainer, `Started Journey: ${user.firstDay}`, 'System initialized. Ready to track progress.');

    // Prepare data for Chart
    const labels = [];
    const goodData = [];
    const badData = [];

    // 2. Continuous Daily Progress & Latest
    if (user.timeline.length === 0) {
        addTimelineItem(timelineContainer, 'No sessions yet', 'Click "Get Started" above to begin your first posture tracking session.');
    } else {
        // Reverse array to show latest first in text timeline
        const sessions = [...user.timeline].reverse();

        sessions.forEach((session, index) => {
            const isLatest = index === 0;
            const totalS = session.goodDuration + session.badDuration;
            const goodPct = totalS > 0 ? Math.round((session.goodDuration / totalS) * 100) : 0;

            const title = isLatest ? `Latest Session: ${session.date}` : `Session: ${session.date}`;
            const desc = `Tracked for ${totalS}s. Good Posture: ${goodPct}%. Bad Time: ${session.badDuration}s.`;

            addTimelineItem(timelineContainer, title, desc, isLatest);
        });

        // For Chart, we want chronological order (oldest to newest)
        user.timeline.forEach((session, index) => {
            // Keep labels short (just time or short date)
            const labelParts = session.date.split(',');
            labels.push(`Session ${index + 1} (${labelParts[0].trim()})`);

            const totalS = session.goodDuration + session.badDuration;
            const goodPct = totalS > 0 ? Math.round((session.goodDuration / totalS) * 100) : 0;
            const badPct = 100 - goodPct;

            goodData.push(goodPct);
            badData.push(badPct);
        });
    }

    renderChart(labels, goodData, badData);
}

function renderChart(labels, goodData, badData) {
    const ctxElement = document.getElementById('progressChart');
    if (!ctxElement) return;

    // Destroy old chart if exists to prevent overlapping
    if (progressChartInstance) {
        progressChartInstance.destroy();
    }

    const ctx = ctxElement.getContext('2d');

    // Default config if no data
    if (labels.length === 0) {
        labels.push('No Data');
        goodData.push(0);
        badData.push(0);
    }

    progressChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: '% Good Posture',
                    data: goodData,
                    backgroundColor: 'rgba(16, 185, 129, 0.7)', // Primary green
                    borderColor: 'rgba(16, 185, 129, 1)',
                    borderWidth: 1
                },
                {
                    label: '% Bad Posture',
                    data: badData,
                    backgroundColor: 'rgba(239, 68, 68, 0.7)', // Danger red
                    borderColor: 'rgba(239, 68, 68, 1)',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { color: '#94a3b8' }, // text-secondary
                    grid: { color: 'rgba(255,255,255,0.1)' }
                },
                x: {
                    ticks: { color: '#94a3b8' },
                    grid: { color: 'rgba(255,255,255,0.1)' }
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#f8fafc' } // text-primary
                }
            }
        }
    });
}

function addTimelineItem(container, title, desc, isHighlight = false) {
    const div = document.createElement('div');
    div.className = `timeline-item ${isHighlight ? 'highlight' : ''}`;
    div.innerHTML = `
        <h4>${title}</h4>
        <p>${desc}</p>
    `;
    container.appendChild(div);
}

// API for script.js to save session
window.saveSessionToTimeline = function (goodDuration, badDuration) {
    if (!currentUser) {
        alert("Session ended. (Log in to save your posture data to your timeline!)");
        return;
    }

    const db = getDB();
    const session = {
        date: new Date().toLocaleString(),
        goodDuration: Math.round(goodDuration),
        badDuration: Math.round(badDuration)
    };

    db.users[currentUser].timeline.push(session);
    saveDB(db);

    // Refresh UI
    loadUserDashboard();
    alert("Session saved to your Medical Timeline!");
};

// Event Listeners
if (elementsAuth.navLoginBtn) {
    elementsAuth.navLoginBtn.addEventListener('click', (e) => {
        e.preventDefault();
        elementsAuth.loginModal.classList.remove('hidden');
    });
}

if (elementsAuth.navLogoutBtn) {
    elementsAuth.navLogoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        logOut();
    });
}

if (elementsAuth.loginBtn) elementsAuth.loginBtn.addEventListener('click', logIn);
if (elementsAuth.signupBtn) elementsAuth.signupBtn.addEventListener('click', signUp);

document.getElementById('save-med-btn')?.addEventListener('click', saveMedicalHistory);

document.getElementById('close-login-modal')?.addEventListener('click', () => {
    elementsAuth.loginModal.classList.add('hidden');
});

// Init
updateNavUI();
if (currentUser) loadUserDashboard();
