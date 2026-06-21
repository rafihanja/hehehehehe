const canvas = document.getElementById('galaxy');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const audio = document.getElementById('bgm');

let particles = [];
let shootingStars = [];
const PARTICLE_COUNT = 3000;
const SHOOTING_STAR_COUNT = 8;
let mode = "galaxy";
let sceneIndex = 0;
let finaleTimers = [];

function resize() { width = canvas.width = window.innerWidth; height = canvas.height = window.innerHeight; }
window.addEventListener('resize', resize);
resize();

// ========== FORMATION GENERATOR ==========
const formationTypes = ['spiral', 'heart', 'ring', 'star5', 'doubleRing', 'infinity', 'scatter'];

function getFormationPositions(type, count, minR, noise, scaleMult) {
    const cx = width / 2, cy = height / 2;
    const scale = Math.min(width, height) * (scaleMult || 0.38);
    const positions = [];
    minR = minR || 0;
    noise = noise !== undefined ? noise : 40; // Default high noise = abstract shapes

    for (let i = 0; i < count; i++) {
        let x, y, t = i / count;

        switch (type) {
            case 'spiral': {
                let arms = 3, armOff = (i % arms) * (Math.PI * 2 / arms);
                let r = Math.max(t * scale, minR);
                let a = armOff + t * 6;
                x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
                x += (Math.random()-0.5)*noise; y += (Math.random()-0.5)*noise;
                break;
            }
            case 'heart': {
                let a = t * Math.PI * 2, s = scale * 0.042;
                x = cx + s * 16 * Math.pow(Math.sin(a), 3);
                y = cy - s * (13*Math.cos(a) - 5*Math.cos(2*a) - 2*Math.cos(3*a) - Math.cos(4*a));
                let dx = x - cx, dy = y - cy, d = Math.sqrt(dx*dx + dy*dy);
                if (d < minR && d > 0) { x = cx + (dx/d)*minR; y = cy + (dy/d)*minR; }
                x += (Math.random()-0.5)*noise; y += (Math.random()-0.5)*noise;
                break;
            }
            case 'ring': {
                let a = t * Math.PI * 2;
                let r = Math.max(scale * 0.75, minR) + (Math.random()-0.5)*noise;
                x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
                break;
            }
            case 'star5': {
                let a = t * Math.PI * 2 - Math.PI/2;
                let seg = Math.PI * 2 / 5;
                let segT = ((a + Math.PI/2) % seg) / seg;
                if (segT < 0) segT += 1;
                let outerR = scale * 0.9, innerR = Math.max(scale * 0.38, minR);
                let r = segT < 0.5
                    ? outerR + (innerR - outerR) * (segT * 2)
                    : innerR + (outerR - innerR) * ((segT - 0.5) * 2);
                r += (Math.random()-0.5)*noise;
                x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
                break;
            }
            case 'doubleRing': {
                let a = t * Math.PI * 2;
                let r = (i % 2 === 0) ? Math.max(scale*0.55, minR) : scale * 0.85;
                r += (Math.random()-0.5)*noise;
                x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
                break;
            }
            case 'infinity': {
                let a = t * Math.PI * 2, s = scale * 0.8;
                let denom = 1 + Math.sin(a)*Math.sin(a);
                x = cx + s * Math.cos(a) / denom;
                y = cy + s * Math.sin(a)*Math.cos(a) / denom;
                let dx2 = x - cx, dy2 = y - cy, d2 = Math.sqrt(dx2*dx2 + dy2*dy2);
                if (d2 < minR && d2 > 0) { x = cx + (dx2/d2)*minR; y = cy + (dy2/d2)*minR; }
                x += (Math.random()-0.5)*noise; y += (Math.random()-0.5)*noise;
                break;
            }
            default: {
                let a = Math.random() * Math.PI * 2;
                let r = Math.max(Math.random() * scale, minR);
                x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r;
                break;
            }
        }
        positions.push({ x, y });
    }
    return positions;
}

// ========== PARTICLE ==========
class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.size = Math.random() * 2 + 1;
        this.baseAlpha = Math.random() * 0.8 + 0.2;
        this.alpha = this.baseAlpha;
        this.isText = false;
        this.inFormation = false;
        this.isAmbient = false;
        this.locked = false;
        this.rotSpeed = 0.001 + Math.random() * 0.002; // Unique per-particle for organic feel
    }

    update() {
        if (this.locked) return;

        if (mode === "galaxy") {
            this.x += this.vx; this.y += this.vy;
            if (this.x < 0) this.x = width; if (this.x > width) this.x = 0;
            if (this.y < 0) this.y = height; if (this.y > height) this.y = 0;
        } else if (mode === "text") {
            if (this.isText) {
                // Text stars: gentle shimmer in place
                this.x += (Math.random() - 0.5) * 0.25;
                this.y += (Math.random() - 0.5) * 0.25;
            } else if (this.isAmbient) {
                // Unlimited ambient drift: fills the screen organically
                this.x += this.vx * 0.4;
                this.y += this.vy * 0.4;
                if (this.x < 0) this.x = width; if (this.x > width) this.x = 0;
                if (this.y < 0) this.y = height; if (this.y > height) this.y = 0;
            } else if (this.inFormation) {
                // Formation stars (like peak heart): slow rotation around center
                let dx = this.x - width/2, dy = this.y - height/2;
                let cos = Math.cos(this.rotSpeed * 0.5), sin = Math.sin(this.rotSpeed * 0.5);
                this.x = width/2 + dx * cos - dy * sin;
                this.y = height/2 + dx * sin + dy * cos;
                this.x += (Math.random() - 0.5) * 0.15;
                this.y += (Math.random() - 0.5) * 0.15;
            } else {
                // Free drift
                this.x += this.vx; this.y += this.vy;
                if (this.x < -10) this.x = width + 10; if (this.x > width + 10) this.x = -10;
                if (this.y < -10) this.y = height + 10; if (this.y > height + 10) this.y = -10;
            }
        } else if (mode === "finale") {
            // Each particle rotates at its own gentle speed — organic feel
            let dx = this.x - width/2, dy = this.y - height/2;
            let cos = Math.cos(this.rotSpeed), sin = Math.sin(this.rotSpeed);
            this.x = width/2 + dx * cos - dy * sin;
            this.y = height/2 + dx * sin + dy * cos;
            this.x += (Math.random() - 0.5) * 0.15;
            this.y += (Math.random() - 0.5) * 0.15;
        }
    }

    draw() {
        let s = this.isText ? Math.max(this.size, 1.8) : this.size; // Text stars: minimum size for clarity
        ctx.beginPath();
        ctx.arc(this.x, this.y, s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${this.alpha})`;
        ctx.fill();
    }
}

// ========== SHOOTING STAR ==========
class ShootingStar {
    constructor() { this.reset(); }
    reset() {
        this.x = Math.random() * width * 1.5; this.y = -50;
        this.len = Math.random() * 80 + 30; this.speed = Math.random() * 10 + 6;
        this.size = Math.random() * 1.5 + 0.5; this.opacity = 0;
        this.waitTime = Math.random() * 300 + 100; this.active = false;
    }
    update() {
        if (!this.active) { this.waitTime--; if (this.waitTime <= 0) { this.active = true; this.opacity = 1; } return; }
        this.x -= this.speed; this.y += this.speed; this.opacity -= 0.01;
        if (this.opacity <= 0 || this.x < -100 || this.y > height + 100) this.reset();
    }
    draw() {
        if (!this.active) return;
        ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + this.len, this.y - this.len);
        ctx.lineWidth = this.size; ctx.strokeStyle = `rgba(255, 255, 255, ${this.opacity})`; ctx.stroke();
    }
}

// ========== INIT ==========
for (let i = 0; i < PARTICLE_COUNT; i++) particles.push(new Particle());
for (let i = 0; i < SHOOTING_STAR_COUNT; i++) shootingStars.push(new ShootingStar());

// ========== HELPERS ==========
function tweenParticle(p, props) {
    p.locked = true;
    gsap.to(p, { ...props, onComplete: () => { p.locked = false; } });
}

function applyDrift(p, styleIdx) {
    switch (styleIdx % 5) {
        case 0: p.vx = (Math.random()-0.5)*0.3; p.vy = -Math.random()*0.3-0.05; break;
        case 1: p.vx = -Math.random()*0.2-0.05; p.vy = Math.random()*0.2+0.05; break;
        case 2: { let a=Math.atan2(p.y-height/2,p.x-width/2),s=0.05+Math.random()*0.15; p.vx=Math.cos(a)*s; p.vy=Math.sin(a)*s; break; }
        case 3: { let a=Math.atan2(p.y-height/2,p.x-width/2); p.vx=Math.cos(a+Math.PI/2)*0.2; p.vy=Math.sin(a+Math.PI/2)*0.2; break; }
        case 4: p.vx = (Math.random()-0.5)*0.4; p.vy = (Math.random()-0.5)*0.4; break;
    }
}

function getTextCoordinates(text) {
    const tc = document.createElement('canvas'), tCtx = tc.getContext('2d');
    tc.width = width; tc.height = height;
    tCtx.fillStyle = "white";
    // Adaptive font: shorter text = bigger, longer text shrinks to fit
    let fontSize = Math.min(width / (text.length * 0.6), 75);
    fontSize = Math.max(fontSize, 28);
    tCtx.font = `bold ${fontSize}px Arial`;
    tCtx.textAlign = "center"; tCtx.textBaseline = "middle";
    tCtx.fillText(text, width / 2, height / 2);
    const imgData = tCtx.getImageData(0, 0, width, height).data;
    let coords = [];
    for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
            if (imgData[(y * width + x) * 4 + 3] > 128) coords.push({ x, y });
        }
    }
    const MAX_TEXT = Math.floor(PARTICLE_COUNT * 0.8); // 80% for text, 20% for formations
    if (coords.length > MAX_TEXT) {
        // Even distribution — no random gaps
        const step = coords.length / MAX_TEXT;
        let even = [];
        for (let i = 0; i < MAX_TEXT; i++) even.push(coords[Math.floor(i * step)]);
        coords = even;
    }
    return coords;
}

// ========== MORPH FINALE ==========
function morphFinale(formationType) {
    const positions = getFormationPositions(formationType, PARTICLE_COUNT, 0);
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        // Stagger: slight delay based on current distance from center for wave effect
        let dx = p.x - width/2, dy = p.y - height/2;
        let dist = Math.sqrt(dx*dx + dy*dy);
        let maxDist = Math.min(width, height) * 0.5;
        let delay = (dist / maxDist) * 0.8; // 0 to 0.8s stagger

        p.locked = true;
        gsap.to(p, {
            x: positions[i].x, y: positions[i].y,
            alpha: p.baseAlpha,
            duration: 2.5 + Math.random(),
            delay: delay,
            ease: "power2.inOut",
            onComplete: () => { p.locked = false; }
        });
    }
}

// ========== FORM TEXT ==========
const bgFormations = ['ring', 'spiral', 'heart', 'doubleRing', 'star5', 'infinity', 'scatter'];

function formText(item) {
    const text = item.text;

    // --- FINALE ---
    if (text === "[FINALE]") {
        mode = "finale";
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.isText = false; p.inFormation = false;

            // Stagger implosion: outer stars get pulled in slightly later
            let dx = p.x - width/2, dy = p.y - height/2;
            let dist = Math.sqrt(dx*dx + dy*dy);
            let maxDist = Math.min(width, height) * 0.6;
            let delay = Math.min((dist / maxDist) * 1.0, 1.0);

            p.locked = true;
            gsap.to(p, {
                x: width/2, y: height/2, alpha: 1,
                duration: 2.5, delay: delay,
                ease: "power3.in",
                onComplete: () => {
                    let total = particles.length, arms = 3;
                    let armOff = (i % arms) * (Math.PI * 2 / arms);
                    let d = i / total;
                    let radius = d * (Math.min(width, height) * 0.8);
                    let angle = armOff + d * 6;
                    // Stagger explosion: inner stars shoot out first
                    let expDelay = d * 0.5;
                    p.locked = true;
                    gsap.to(p, {
                        x: width/2 + Math.cos(angle)*radius,
                        y: height/2 + Math.sin(angle)*radius,
                        alpha: p.baseAlpha,
                        duration: 2.5 + Math.random()*1.5,
                        delay: expDelay,
                        ease: "expo.out",
                        onComplete: () => { p.locked = false; }
                    });
                }
            });
        }

        // Morph through shapes after initial spiral
        const finaleShapes = ['heart', 'star5', 'ring', 'infinity', 'doubleRing', 'spiral'];
        finaleTimers.forEach(t => clearTimeout(t));
        finaleTimers = [];
        for (let s = 0; s < finaleShapes.length; s++) {
            finaleTimers.push(setTimeout(() => morphFinale(finaleShapes[s]), 9000 + s * 6000));
        }
        return;
    }

    // --- EMPTY (between texts) ---
    if (text === "") {
        mode = "text";
        sceneIndex++;
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.isText = false; p.inFormation = false;
            applyDrift(p, sceneIndex);

            // Stagger: particles near center (text) disperse last, edge ones first
            let dx = p.x - width/2, dy = p.y - height/2;
            let dist = Math.sqrt(dx*dx + dy*dy);
            let maxDist = Math.min(width, height) * 0.3;
            let delay = Math.max(0, (1 - dist / maxDist) * 0.6);

            p.locked = true;
            gsap.to(p, {
                alpha: p.baseAlpha * 0.6,
                duration: 1.5 + Math.random() * 0.5,
                delay: delay,
                ease: "sine.inOut",
                onComplete: () => { p.locked = false; }
            });
        }
        return;
    }

    // --- TEXT SCENE ---
    mode = "text";
    sceneIndex++;

    const coords = getTextCoordinates(text);
    if (coords.length === 0) return;

    // === SPECIAL: "I still like you." = PEAK MOMENT ===
    const isPeak = (text === "I still like you.");
    const unusedCount = PARTICLE_COUNT - coords.length;
    let bgPositions = [];
    
    if (isPeak) {
        // Peak: full-screen heart
        bgPositions = getFormationPositions('heart', unusedCount, 0, 5, 0.7);
    } else {
        // Unlimited ambient stars across the ENTIRE screen
        for (let i = 0; i < unusedCount; i++) {
            bgPositions.push({ x: Math.random() * width, y: Math.random() * height });
        }
    }

    let unusedIdx = 0;
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (i < coords.length) {
            // === TEXT STAR ===
            p.isText = true; p.inFormation = false;

            let dx = p.x - coords[i].x, dy = p.y - coords[i].y;
            let dist = Math.sqrt(dx*dx + dy*dy);
            let maxDist = Math.min(width, height);
            let delay = (dist / maxDist) * 0.4;

            tweenParticle(p, {
                x: coords[i].x, y: coords[i].y,
                alpha: p.baseAlpha,
                duration: 1.8 + Math.random() * 0.5,
                delay: delay,
                ease: "power2.inOut"
            });
        } else {
            // === BACKGROUND AMBIENT / FORMATION STAR ===
            p.isText = false; 
            p.inFormation = isPeak;
            p.isAmbient = !isPeak;
            const target = bgPositions[unusedIdx++];

            tweenParticle(p, {
                x: target.x, y: target.y,
                alpha: p.baseAlpha * (isPeak ? 0.45 : 0.35),
                duration: 2.5 + Math.random() * 1.0,
                delay: Math.random() * 0.5,
                ease: "sine.inOut"
            });
        }
    }

    // === PEAK SCENE SPECTACULAR: Heartbeat pulse + shooting star burst ===
    if (isPeak) {
        // After heart forms (~3s), trigger heartbeat pulse
        setTimeout(() => {
            for (let i = coords.length; i < particles.length; i++) {
                const p = particles[i];
                if (!p.inFormation) continue;
                let dx = p.x - width/2, dy = p.y - height/2;
                let dist = Math.sqrt(dx*dx + dy*dy);
                let angle = Math.atan2(dy, dx);
                let expandR = dist * 1.35; // Expand heart 35%

                // BEAT 1: Expand outward + brighten
                p.locked = true;
                gsap.to(p, {
                    x: width/2 + Math.cos(angle) * expandR,
                    y: height/2 + Math.sin(angle) * expandR,
                    alpha: p.baseAlpha * 0.7,
                    duration: 0.8, ease: "power2.out",
                    onComplete: () => {
                        // Contract back
                        gsap.to(p, {
                            x: width/2 + Math.cos(angle) * dist,
                            y: height/2 + Math.sin(angle) * dist,
                            alpha: p.baseAlpha * 0.4,
                            duration: 0.8, ease: "power2.in",
                            onComplete: () => {
                                // BEAT 2: Expand again
                                gsap.to(p, {
                                    x: width/2 + Math.cos(angle) * expandR * 1.1,
                                    y: height/2 + Math.sin(angle) * expandR * 1.1,
                                    alpha: p.baseAlpha * 0.8,
                                    duration: 0.7, ease: "power2.out",
                                    onComplete: () => {
                                        // Settle back gently
                                        gsap.to(p, {
                                            x: width/2 + Math.cos(angle) * dist,
                                            y: height/2 + Math.sin(angle) * dist,
                                            alpha: p.baseAlpha * 0.35,
                                            duration: 1.2, ease: "sine.inOut",
                                            onComplete: () => { p.locked = false; }
                                        });
                                    }
                                });
                            }
                        });
                    }
                });
            }
            // Burst all shooting stars at once
            for (let i = 0; i < shootingStars.length; i++) {
                shootingStars[i].active = true;
                shootingStars[i].opacity = 1;
                shootingStars[i].x = Math.random() * width * 1.5;
                shootingStars[i].y = -50;
            }
        }, 3000);
    }
}

// ========== ANIMATION LOOP ==========
function animate() {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < particles.length; i++) { particles[i].update(); particles[i].draw(); }
    for (let i = 0; i < shootingStars.length; i++) { shootingStars[i].update(); shootingStars[i].draw(); }
    requestAnimationFrame(animate);
}

// ========== TIMELINE ==========
const timeline = [
    { time: 10, text: "Hey Annisa..." },
    { time: 15, text: "" },
    { time: 18, text: "Are you listening to the song?" },
    { time: 24, text: "" },
    { time: 27, text: "It's a good song, right?" },
    { time: 33, text: "" },
    { time: 38, text: "Actually..." },
    { time: 43, text: "" },
    { time: 47, text: "I didn't just ask you to listen to it." },
    { time: 54, text: "" },
    { time: 58, text: "There's something I've been keeping to myself." },
    { time: 66, text: "" },
    { time: 70, text: "Even after all the time that has passed..." },
    { time: 78, text: "" },
    { time: 82, text: "And no matter how much things have changed," },
    { time: 90, text: "" },
    { time: 94, text: "Up until this very moment," },
    { time: 100, text: "" },
    { time: 105, text: "I still like you." },
    { time: 112, text: "" },
    { time: 116, text: "And honestly... I don't even know why." },
    { time: 123, text: "" },
    { time: 126, text: "I just wanted you to know." },
    { time: 132, text: "" },
    { time: 135, text: "So... what do you think?" },
    { time: 142, text: "[FINALE]" }
];

let currentScene = -1;

function checkTimeline() {
    if (audio.paused) return;
    const time = audio.currentTime;
    let activeIndex = -1;
    for (let i = timeline.length - 1; i >= 0; i--) {
        if (time >= timeline[i].time) { activeIndex = i; break; }
    }
    if (activeIndex !== currentScene && activeIndex !== -1) {
        currentScene = activeIndex;
        formText(timeline[currentScene]);
    }
    requestAnimationFrame(checkTimeline);
}

// ========== START ==========
overlay.addEventListener('click', () => {
    overlay.style.opacity = '0';
    setTimeout(() => overlay.style.display = 'none', 1500);
    audio.play().then(() => { animate(); checkTimeline(); }).catch(e => {
        console.error("Audio play failed:", e); animate();
    });
});

ctx.clearRect(0, 0, width, height);
particles.forEach(p => p.draw());
