// Basic DOM Elements
const elements = {
    getStartedBtn: document.getElementById('get-started-btn'),
    startTrackingBtn: document.getElementById('start-tracking-btn'),
    aiCameraSection: document.getElementById('ai-camera-section'),
    progressTracker: document.getElementById('progress-tracker'),
    homeSection: document.getElementById('home'),
    videoElement: document.getElementById('videoElement'),
    canvasElement: document.getElementById('canvasElement'),
    videoWrapper: document.getElementById('video-wrapper'),
    feedbackBadge: document.getElementById('feedback-badge'),
    loadingOverlay: document.getElementById('ai-loading'),
    stopCameraBtn: document.getElementById('stop-camera-btn')
};

// Audio Context for Beep
let audioCtx;
function playBeep() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(440, audioCtx.currentTime); // 440 Hz

    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.5);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.5);
}

// AI & Camera Logic
let camera;
let pose;
let isCameraRunning = false;
let lastBeepTime = 0;

// Session Tracking State
let sessionActive = false;
let sessionStartTime = 0;
let lastFrameTime = 0;
let totalGoodTime = 0;
let totalBadTime = 0;

if (elements.getStartedBtn) {
    // Top Hero Button
    elements.getStartedBtn.addEventListener('click', () => {
        if (!sessionStorage.getItem('innikoCurrentUser')) {
            // Prompt Log In First
            document.getElementById('login-modal').classList.remove('hidden');
        } else {
            // Scroll to tracker
            window.scrollTo({ top: elements.progressTracker.offsetTop, behavior: 'smooth' });
        }
    });
}

if (elements.startTrackingBtn) {
    // Action inside Dashboard to Reveal AI Camera
    elements.startTrackingBtn.addEventListener('click', () => {
        elements.aiCameraSection.classList.remove('hidden');
        elements.startTrackingBtn.classList.add('hidden');
        initMediaPipe();
        // Scroll slightly down
        window.scrollTo({ top: elements.aiCameraSection.offsetTop - 100, behavior: 'smooth' });
    });
}

if (elements.stopCameraBtn) {
    elements.stopCameraBtn.addEventListener('click', () => {
        stopCamera();
        elements.aiCameraSection.classList.add('hidden');
        elements.startTrackingBtn.classList.remove('hidden');
    });
}

function stopCamera() {
    if (camera) {
        camera.stop();
        isCameraRunning = false;
        sessionActive = false;

        // Save Session if it was running
        if (window.saveSessionToTimeline && (totalGoodTime > 0 || totalBadTime > 0)) {
            window.saveSessionToTimeline(totalGoodTime, totalBadTime);
            // Reset counters
            totalGoodTime = 0;
            totalBadTime = 0;
        }
    }
    elements.loadingOverlay.style.display = 'flex';
    elements.feedbackBadge.className = 'feedback-badge';
    elements.feedbackBadge.textContent = 'Analyzing...';
    elements.videoWrapper.className = 'video-wrapper';

    // Clear canvas
    if (elements.canvasElement) {
        const canvasCtx = elements.canvasElement.getContext('2d');
        canvasCtx.clearRect(0, 0, elements.canvasElement.width, elements.canvasElement.height);
    }
}

function initMediaPipe() {
    if (isCameraRunning) return;

    // Initialize Canvas Context
    const canvasCtx = elements.canvasElement.getContext('2d');

    // Initialize Pose Model
    pose = new Pose({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
        }
    });

    pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });

    pose.onResults((results) => onResults(results, canvasCtx));

    // Initialize Camera
    camera = new Camera(elements.videoElement, {
        onFrame: async () => {
            if (elements.videoElement.videoWidth > 0) {
                elements.canvasElement.width = elements.videoElement.videoWidth;
                elements.canvasElement.height = elements.videoElement.videoHeight;
                await pose.send({ image: elements.videoElement });
            }
        },
        width: 640,
        height: 480
    });

    camera.start().then(() => {
        isCameraRunning = true;
        elements.loadingOverlay.style.display = 'none';
    }).catch(err => {
        alert("Could not access camera. Please ensure permissions are granted.");
        console.error(err);
        stopCamera();
    });
}

function onResults(results, canvasCtx) {
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, elements.canvasElement.width, elements.canvasElement.height);

    if (results.poseLandmarks) {
        // Draw Pose
        drawConnectors(canvasCtx, results.poseLandmarks, POSE_CONNECTIONS, { color: 'rgba(255,255,255,0.5)', lineWidth: 2 });
        drawLandmarks(canvasCtx, results.poseLandmarks, { color: '#10B981', lineWidth: 1, radius: 2 });

        // Basic Posture Logic using relative distances to support all camera distances
        const nose = results.poseLandmarks[0];
        const leftShoulder = results.poseLandmarks[11];
        const rightShoulder = results.poseLandmarks[12];

        let isGoodPosture = true;

        if (leftShoulder && rightShoulder && nose) {
            // Calculate distance between shoulders to use as a dynamic scale
            const shoulderDist = Math.abs(leftShoulder.x - rightShoulder.x);

            // Calculate vertical head drop (Midpoint of shoulders Y - Nose Y)
            const midShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
            const headDrop = midShoulderY - nose.y;

            // Calculate shoulder slope (Leaning left or right)
            const shoulderSlope = Math.abs(leftShoulder.y - rightShoulder.y);

            // A healthy posture requires the head to be sufficiently above the shoulders
            // and the shoulders should be level. 
            // If headDrop is less than 45% of shoulder width, they are slouching/leaning forward.
            // If shoulderSlope is greater than 20% of shoulder width, they are leaning sideways.
            if (headDrop < shoulderDist * 0.45 || shoulderSlope > shoulderDist * 0.2) {
                isGoodPosture = false;
            }
        }

        updateFeedbackUI(isGoodPosture);
        // Session Tracking Integration
        const now = performance.now();
        if (!sessionActive) {
            sessionActive = true;
            sessionStartTime = now;
            lastFrameTime = now;
        } else {
            const timeDeltaSec = (now - lastFrameTime) / 1000;
            if (isGoodPosture) {
                totalGoodTime += timeDeltaSec;
            } else {
                totalBadTime += timeDeltaSec;
            }
            lastFrameTime = now;
        }

    } else {
        // No person detected clearly, pause tracking
        lastFrameTime = performance.now(); // update time to avoid jumps
        elements.videoWrapper.className = 'video-wrapper';
        elements.feedbackBadge.className = 'feedback-badge';
        elements.feedbackBadge.textContent = 'Visible frame required';
    }

    canvasCtx.restore();
}

function updateFeedbackUI(isGood) {
    if (isGood) {
        elements.videoWrapper.className = 'video-wrapper good-posture';
        elements.feedbackBadge.className = 'feedback-badge good';
        elements.feedbackBadge.textContent = 'Good';
    } else {
        elements.videoWrapper.className = 'video-wrapper bad-posture';
        elements.feedbackBadge.className = 'feedback-badge bad';
        elements.feedbackBadge.textContent = 'Bad Posture';

        // Beep frequency control (every 3 seconds max)
        const now = Date.now();
        if (now - lastBeepTime > 3000) {
            playBeep();
            lastBeepTime = now;
        }
    }
}
