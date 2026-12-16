const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
app.use(express.json({ limit: '10mb' }));

// Automatically serve static assets and index.html from 'public'
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

// Connect to the MoraleO database
const db = new sqlite3.Database('./MoraleO.db', (err) => {
    if (err) {
        console.error("Error opening database:", err.message);
    } else {
        console.log("Connected to the MoraleO mission database.");
        
        // 1. Ensure the core users table structure is active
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
            unit TEXT,
            is_admin INTEGER DEFAULT 0
        )`, (tableErr) => {
            if (!tableErr) {
                // Seed a default admin user if table is empty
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
                            if (!insertErr) {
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

        // 2. Ensure the checks table structure is active
        db.run(`CREATE TABLE IF NOT EXISTS checks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            check_date TEXT,
            check_number TEXT,
            unit TEXT,
            paid_to TEXT,
            memo_for TEXT,
            amount REAL,
            tracking_number TEXT,
            submitted_by TEXT,
            timestamp TEXT
        )`);
    }
});

// Authentication Endpoint
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    db.get("SELECT * FROM users WHERE username = ? AND password = ?", [username, password], (err, row) => {
        if (err) {
            return res.status(500).json({ success: false, message: 'Internal server error.' });
        }
        if (row) {
            res.json({ success: true, user: row });
        } else {
            res.status(401).json({ success: false, message: 'Invalid credentials.' });
        }
    });
});

// Submit a New Check Endpoint
app.post('/checks', (req, res) => {
    const { checkDate, checkNumber, unit, paidTo, memoFor, amount, trackingNumber, submittedBy } = req.body;
    
    const now = new Date();
    const ts = (now.getMonth() + 1).toString().padStart(2, '0') + "/" + 
               now.getDate().toString().padStart(2, '0') + "/" + 
               now.getFullYear().toString().slice(-2) + " " + 
               now.getHours().toString().padStart(2, '0') + ":" + 
               now.getMinutes().toString().padStart(2, '0');

    const sql = `INSERT INTO checks (
        check_date, check_number, unit, paid_to, memo_for, amount, tracking_number, submitted_by, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    db.run(sql, [checkDate, checkNumber, unit, paidTo, memoFor, amount, trackingNumber, submittedBy || 'Unknown', ts], function(err) {
        if (err) {
            console.error("Error inserting check:", err.message);
            return res.status(500).json({ success: false, message: 'Database error while saving check.' });
        }
        res.json({ success: true, id: this.lastID });
    });
});

// Fetch All Checks for the Ledger Endpoint
app.get('/checks', (req, res) => {
    db.all("SELECT * FROM checks ORDER BY id DESC", [], (err, rows) => {
        if (err) {
            console.error("Error fetching checks:", err.message);
            return res.status(500).json({ success: false });
        }
        res.json({ success: true, checks: rows });
    });
});

// Root fallback route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Startup Server
app.listen(3000, () => {
    console.log("MoraleO Database server running at http://localhost:3000");
});
