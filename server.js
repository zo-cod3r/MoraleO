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
            role TEXT,
            is_admin INTEGER DEFAULT 0,
            admin_justification TEXT,
            admin_request_date TEXT,
            sec_q1 TEXT,
            sec_a1 TEXT,
            sec_q2 TEXT,
            sec_a2 TEXT
        )`, (tableErr) => {
            if (!tableErr) {
                // Safe auto-migrations in case the users table was created in an earlier step
                db.run("ALTER TABLE users ADD COLUMN unit TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN role TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN admin_justification TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN admin_request_date TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN sec_q1 TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN sec_a1 TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN sec_q2 TEXT", () => {});
                db.run("ALTER TABLE users ADD COLUMN sec_a2 TEXT", () => {});

                // Seed default admin user if table is empty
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
                            'HQ',              // unit
                            'System Admin',    // role
                            1                  // is_admin
                        ];
                        
                        const stmt = db.prepare(`
                            INSERT INTO users (
                                username, password, firstName, middleInitial, 
                                lastName, email, phone, rank, unit, role, is_admin
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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

        // 3. Ensure the role_request_history table structure is active (GLACIER)
        db.run(`CREATE TABLE IF NOT EXISTS role_request_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT, 
            target_user TEXT,
            target_username TEXT,
            unit TEXT, 
            role TEXT, 
            justification TEXT, 
            action TEXT, 
            processed_by TEXT, 
            timestamp TEXT,
            admin_reason TEXT,
            admin_email TEXT
        )`);
        
        // 4. Ensure the recruiting_offices table structure is active
        db.run(`CREATE TABLE IF NOT EXISTS recruiting_offices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            region TEXT,
            office_name TEXT,
            ad_members INTEGER DEFAULT 0,
updated_at TEXT,
            updated_by TEXT
        )`);
    }
});

// --- AUTHENTICATION ---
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

// --- CHECKS ROUTES ---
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

// --- RECRUITING OFFICES ROUTES (UNIT & PAL MANAGER) ---
app.get('/recruiting-offices/:region', (req, res) => {
    db.all("SELECT * FROM recruiting_offices WHERE region = ? ORDER BY office_name ASC", [req.params.region], (err, rows) => {
        if (err) {
            console.error("Error fetching recruiting offices:", err.message);
            return res.status(500).json({ success: false });
        }
        res.json({ success: true, offices: rows });
    });
});

app.post('/recruiting-offices', (req, res) => {
    const { region, officeName, adMembers, updatedBy } = req.body;
    const now = new Date();
    const ts = (now.getMonth() + 1).toString().padStart(2, '0') + "/" + 
               now.getDate().toString().padStart(2, '0') + "/" + 
               now.getFullYear().toString().slice(-2) + " " + 
               now.getHours().toString().padStart(2, '0') + ":" + 
               now.getMinutes().toString().padStart(2, '0');

    db.run(
        "INSERT INTO recruiting_offices (region, office_name, ad_members, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)",
        [region, officeName, adMembers, ts, updatedBy || 'System'],
        function(err) {
            if (err) {
                console.error("Error adding recruiting office:", err.message);
                return res.status(500).json({ success: false });
            }
            res.json({ success: true, id: this.lastID });
        }
    );
});

app.put('/recruiting-offices/:id', (req, res) => {
    const { officeName, adMembers, updatedBy } = req.body;
    const now = new Date();
    const ts = (now.getMonth() + 1).toString().padStart(2, '0') + "/" + 
               now.getDate().toString().padStart(2, '0') + "/" + 
               now.getFullYear().toString().slice(-2) + " " + 
               now.getHours().toString().padStart(2, '0') + ":" + 
               now.getMinutes().toString().padStart(2, '0');

    db.run(
        "UPDATE recruiting_offices SET office_name = ?, ad_members = ?, updated_at = ?, updated_by = ? WHERE id = ?",
        [officeName, adMembers, ts, updatedBy || 'System', req.params.id],
        (err) => {
            if (err) {
                console.error("Error updating recruiting office:", err.message);
                return res.status(500).json({ success: false });
            }
            res.json({ success: true });
        }
    );
});


app.get('/checks', (req, res) => {
    db.all("SELECT * FROM checks ORDER BY id DESC", [], (err, rows) => {
        if (err) {
            console.error("Error fetching checks:", err.message);
            return res.status(500).json({ success: false });
        }
        res.json({ success: true, checks: rows });
    });
});

// --- SYSTEM ACCOUNTS & ADMIN ROUTES (GLACIER) ---
app.get('/accounts', (req, res) => {
    db.all("SELECT * FROM users", [], (err, rows) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, accounts: rows });
    });
});

app.put('/users/:id', (req, res) => {
    const { firstName, middleInitial, lastName, email, phone, unit, role, rank, is_admin, password, adminJustification, sec_q1, sec_a1, sec_q2, sec_a2 } = req.body;
    
    db.run(`UPDATE users SET 
        firstName=?, middleInitial=?, lastName=?, email=?, phone=?, unit=?, role=?, rank=?, is_admin=?, password=?, 
        admin_justification=COALESCE(?, admin_justification),
        sec_q1=COALESCE(?, sec_q1),
        sec_a1=COALESCE(?, sec_a1),
        sec_q2=COALESCE(?, sec_q2),
        sec_a2=COALESCE(?, sec_a2)
        WHERE id=?`, 
    [firstName, middleInitial, lastName, email, phone, unit, role, rank, is_admin, password, adminJustification, sec_q1, sec_a1, sec_q2, sec_a2, req.params.id], (err) => {
        if (err) {
            console.error("Error updating user:", err.message);
            return res.status(500).json({ success: false });
        }
        res.json({ success: true });
    });
});

app.delete('/users/:id', (req, res) => {
    db.get("SELECT username FROM users WHERE id = ?", [req.params.id], (err, row) => {
        if (row && row.username === 'admin.a.admin') {
            return res.status(400).json({ success: false, message: 'Cannot delete root admin account.' });
        }
        db.run("DELETE FROM users WHERE id = ?", [req.params.id], (err) => {
            if (err) return res.status(500).json({ success: false });
            res.json({ success: true });
        });
    });
});

// --- ADMIN NOTIFICATIONS & ROLE REQUESTS (GLACIER) ---
app.get('/admin/notifications', (req, res) => {
    db.get("SELECT count(*) as count FROM users WHERE admin_justification IS NOT NULL AND admin_justification != '' AND is_admin = 0", [], (err, roleRow) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ 
            success: true, 
            rolesCount: roleRow ? roleRow.count : 0
        });
    });
});

app.get('/admin/requests', (req, res) => {
    db.all("SELECT * FROM users WHERE admin_justification IS NOT NULL AND admin_justification != '' AND is_admin = 0", [], (err, rows) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, requests: rows });
    });
});

app.put('/admin/requests/:id', (req, res) => {
    const { action, processedBy, adminEmail, adminReason } = req.body; 
    const isAdmin = action === 'approve' ? 1 : 0;
    const now = new Date();
    const ts = (now.getMonth()+1).toString().padStart(2,'0') + "/" + 
               now.getDate().toString().padStart(2,'0') + "/" + 
               now.getFullYear().toString().slice(-2) + " " + 
               now.getHours().toString().padStart(2,'0') + ":" + 
               now.getMinutes().toString().padStart(2,'0');
    
    db.get("SELECT username, firstName, lastName, unit, role, admin_justification FROM users WHERE id=?", [req.params.id], (err, user) => {
        if (err || !user) return res.status(500).json({ success: false });
        
        let targetName = (user.firstName + " " + user.lastName).trim() || user.username;
        let actionStr = action === 'approve' ? 'Approved' : 'Denied';
        
        db.run("INSERT INTO role_request_history (target_user, target_username, unit, role, justification, action, processed_by, timestamp, admin_reason, admin_email) VALUES (?,?,?,?,?,?,?,?,?,?)",
        [targetName, user.username, user.unit, user.role, user.admin_justification, actionStr, processedBy || 'System', ts, adminReason || '', adminEmail || ''], (err) => {
            
            db.run("UPDATE users SET is_admin=?, admin_justification='' WHERE id=?", [isAdmin, req.params.id], (err) => {
                if (err) return res.status(500).json({ success: false });
                res.json({ success: true });
            });
        });
    });
});

app.get('/admin/requests/history', (req, res) => {
    db.all("SELECT * FROM role_request_history ORDER BY id DESC", [], (err, rows) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, history: rows });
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
