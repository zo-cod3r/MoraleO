const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
app.use(express.json({ limit: '10mb' }));

// Serve static assets out of the public folder
app.use(express.static(path.join(__dirname, 'public')));

// Connect to GLACIER database backend
const db = new sqlite3.Database('./glacier.db', (err) => {
    if (err) {
        console.error("Error opening database:", err.message);
    } else {
        console.log("Connected to the GLACIER database backend for MoraleO operations.");
        
        // Ensure core user table structure is active
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            username TEXT UNIQUE, 
            password TEXT, 
            firstName TEXT, 
            middleInitial TEXT, 
            lastName TEXT, 
            email TEXT, 
            phone TEXT,
            rank TEXT,
            is_admin INTEGER DEFAULT 0
        )`);
    }
});

// Authentication Endpoint
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    db.get("SELECT * FROM users WHERE username = ? AND password = ?", [username, password], (err, row) => {
        if (err) {
            console.error("Database query error:", err.message);
            return res.status(500).json({ success: false, message: 'Internal server error.' });
        }
        if (row) {
            res.json({ success: true, user: row });
        } else {
            res.status(401).json({ success: false, message: 'Invalid credentials.' });
        }
    });
});

// Serve index.html as the primary landing page
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Startup Server
app.listen(3000, () => {
    console.log("MoraleO Database server running at http://localhost:3000");
});
