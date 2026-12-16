const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
app.use(express.json({ limit: '10mb' }));

// 1. Automatically serve static assets and index.html from 'public'
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

// 2. Connect to the brand-new MoraleO database
const db = new sqlite3.Database('./MoraleO.db', (err) => {
    if (err) {
        console.error("Error opening database:", err.message);
    } else {
        console.log("Connected to the brand-new MoraleO mission database.");
        
        // Ensure the core users table structure is active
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
        )`, (tableErr) => {
            if (!tableErr) {
                // Seed a default admin user so you can log in immediately
                db.get("SELECT count(*) as count FROM users", (queryErr, row) => {
                    if (row && row.count === 0) {
                        const defaultAdmin = [
                            'admin.a.admin',   // username
                            'moraleOPass123',  // password
                            'Admin',           // firstName
                            'A',               // middleInitial
                            'Administrator',   // lastName
                            'admin@moraleo.mil',// email
                            '555-0100',        // phone
                            'CDR',             // rank
                            1                  // is_admin
                        ];
                        
                        const stmt = db.prepare(`
                            INSERT INTO users (
                                username, password, firstName, middleInitial, 
                                lastName, email, phone, rank, is_admin
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        `);
                        
                        stmt.run(defaultAdmin, (insertErr) => {
                            if (insertErr) {
                                console.error("Error seeding default admin:", insertErr.message);
                            } else {
                                console.log("-------------------------------------------------");
                                console.log("Default Admin Account Created Successfully!");
                                console.log("Username: admin.a.admin");
                                console.log("Password: moraleOPass123");
                                console.log("-------------------------------------------------");
                            }
                        });
                        stmt.finalize();
                    }
                });
            }
        });
    }
});

// 3. Authentication Endpoint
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

// 4. Fallback root route (No wildcards needed; completely bypasses path-to-regexp)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Startup Server
app.listen(3000, () => {
    console.log("MoraleO Database server running at http://localhost:3000");
});
