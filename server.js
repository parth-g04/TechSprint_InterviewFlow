/**
 * InterviewFlow AI — Express Backend Server
 * Serves static files and provides API endpoints
 */

const express  = require('express');
const path     = require('path');
const app      = express();
const PORT     = process.env.PORT || 3000;

app.use(express.json());

// ─── Serve static frontend ───────────────────────────────────────────────────
app.use(express.static(path.join(__dirname)));

// ─── API: Health Check ───────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        version: '2.0.0',
        service: 'InterviewFlow AI',
        timestamp: new Date().toISOString()
    });
});

// ─── API: Save Session Report ─────────────────────────────────────────────────
const sessionStore = [];

app.post('/api/sessions', (req, res) => {
    try {
        const session = {
            id:        Date.now().toString(36),
            createdAt: new Date().toISOString(),
            ...req.body
        };
        sessionStore.push(session);
        // Keep only last 20 sessions in memory
        if (sessionStore.length > 20) sessionStore.shift();
        res.status(201).json({ success: true, sessionId: session.id });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ─── API: Get Sessions ────────────────────────────────────────────────────────
app.get('/api/sessions', (req, res) => {
    res.json(sessionStore.map(s => ({
        id:          s.id,
        createdAt:   s.createdAt,
        role:        s.role,
        hireability: s.hireability,
        duration:    s.duration
    })));
});

// ─── Root ─────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: 'Not Found' });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n⚡ InterviewFlow AI Server running at http://0.0.0.0:${PORT}`);
    console.log(`   → Health: http://0.0.0.0:${PORT}/api/health`);
    console.log(`   → App:    http://0.0.0.0:${PORT}/\n`);
});

module.exports = app;
