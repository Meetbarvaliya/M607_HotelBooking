// 1. IMPORT PACKAGES
// ==================
require('dotenv').config(); 
const express = require('express');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg'); 

// 2. INITIALIZE THE APP & DB
// ======================
const app = express();
const PORT = process.env.PORT || 3000;

// Database Connection
const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// Database Connection Test
app.get('/testdb', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.send(`Database connected! Server time is: ${result.rows[0].now}`);
  } catch (err) {
    console.error('Database connection error:', err);
    res.status(500).send('Database connection error');
  }
});

// 3. CONFIGURE EXPRESS SETTINGS (MIDDLEWARE)
// =======================================

// View Engine (EJS)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static Files (CSS)
app.use(express.static(path.join(__dirname, 'public')));

// Form Parsing
app.use(express.urlencoded({ extended: true }));

// Session Configuration
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: true,
  cookie: { maxAge: 1000 * 60 * 60 * 24 } // 1 day
}));

// Global Middleware for User & Flash Messages
app.use(async (req, res, next) => {
  // Make user available to all templates
  res.locals.user = null;
  if (req.session.userId) {
    try {
      const result = await pool.query('SELECT id, name, email, role FROM "User" WHERE id = $1', [req.session.userId]);
      if (result.rows.length > 0) {
        res.locals.user = result.rows[0];
      }
    } catch (err) {
      console.error('Error fetching user for middleware:', err);
    }
  }

  // Make flash messages available to all templates
  res.locals.successMessage = req.session.successMessage;
  res.locals.errorMessage = req.session.errorMessage;
  
  // Clear messages from session so they don't show again
  delete req.session.successMessage;
  delete req.session.errorMessage;
  
  next();
});

// Middleware to protect routes
const isAuth = (req, res, next) => {
  if (req.session.userId) {
    next();
  } else {
    res.redirect('/login');
  }
};

// Admin Middleware
const isAdmin = (req, res, next) => {
  if (res.locals.user && res.locals.user.role === 'ADMIN') {
    next();
  } else {
    res.status(403).render('404', { title: 'Forbidden' });
  }
};

// 4. DEFINE YOUR ROUTES
// ===================

// Homepage Route
app.get('/', (req, res) => {
  res.render('home', { title: 'Home' });
});

// === AUTHENTICATION ROUTES ===

// Register Page
app.get('/register', (req, res) => {
  res.render('register', { title: 'Register' });
});

app.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await pool.query(
      'INSERT INTO "User" (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, role',
      [name, email, hashedPassword, 'USER']
    );
    req.session.userId = newUser.rows[0].id;
    req.session.role = newUser.rows[0].role;
    req.session.successMessage = "Welcome! Your account has been created."; 
    res.redirect('/dashboard');
  } catch (err) {
    console.error('Error during registration:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Login Page
app.get('/login', (req, res) => {
  res.render('login', { title: 'Login' });
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM "User" WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      req.session.errorMessage = "Invalid email or password.";
      return res.redirect('/login');
    }
    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (isMatch) {
      req.session.userId = user.id;
      req.session.role = user.role;
      req.session.successMessage = "Logged in successfully!";
      res.redirect('/dashboard');
    } else {
      req.session.errorMessage = "Invalid email or password.";
      res.redirect('/login');
    }
  } catch (err) {
    console.error('Error during login:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Logout
app.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.status(500).render('500', { title: "Error" });
    }
    res.redirect('/');
  });
});

// === USER & BOOKING ROUTES ===

// User Dashboard
app.get('/dashboard', isAuth, async (req, res) => {
  try {
    const query = `
      SELECT 
        booking.id, 
        booking.check_in_date, 
        booking.check_out_date, 
        booking.total_price, 
        room.room_type, 
        hotel.name AS hotel_name
      FROM booking
      JOIN room ON booking.room_id = room.id
      JOIN hotel ON room.hotel_id = hotel.id
      WHERE booking.user_id = $1
      ORDER BY booking.check_in_date DESC
    `;
    const result = await pool.query(query, [req.session.userId]);
    const bookings = result.rows;
    res.render('dashboard', {
      title: 'My Dashboard',
      bookings: bookings
    });
  } catch (err) {
    console.error('Error fetching dashboard bookings:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Create New Booking (with availability check)
app.post('/bookings/new', isAuth, async (req, res) => {
  const { roomId, pricePerNight, checkInDate, checkOutDate } = req.body;
  const userId = req.session.userId;
  const client = await pool.connect();

  try {
    // Check for valid dates
    const date1 = new Date(checkInDate);
    const date2 = new Date(checkOutDate);
    if (date2 <= date1) {
      req.session.errorMessage = "Check-out date must be after check-in date.";
      return res.redirect('back');
    }

    // Step 1: Check for conflicting bookings
    const conflictQuery = `
      SELECT * FROM booking
      WHERE room_id = $1
      AND (
        ($2 < check_out_date) AND ($3 > check_in_date)
      )
    `;
    const conflictResult = await client.query(conflictQuery, [roomId, checkInDate, checkOutDate]);

    if (conflictResult.rows.length > 0) {
      // Conflict found! Room is already booked.
      req.session.errorMessage = "Sorry, this room is already booked for those dates. Please try different dates.";
      res.redirect('back'); 
    } else {
      // Step 2: No conflict. Proceed with booking.
      const diffTime = Math.abs(date2.getTime() - date1.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const totalPrice = diffDays * parseFloat(pricePerNight);

      await client.query(
        'INSERT INTO booking (user_id, room_id, check_in_date, check_out_date, total_price) VALUES ($1, $2, $3, $4, $5)',
        [userId, roomId, checkInDate, checkOutDate, totalPrice]
      );
      
      req.session.successMessage = "Booking confirmed! Your room is reserved.";
      res.redirect('/dashboard');
    }
  } catch (err) {
    console.error('Error creating new booking:', err);
    res.status(500).render('500', { title: "Error" });
  } finally {
    client.release();
  }
});

// --- NEW: Handle Profile Update ---
app.post('/profile/update', isAuth, async (req, res) => {
  const { name } = req.body;
  const userId = req.session.userId;
  
  try {
    // Update the user's name in the database
    await pool.query(
      'UPDATE "User" SET name = $1 WHERE id = $2',
      [name, userId]
    );
    
    // Set a success message
    req.session.successMessage = "Your profile has been updated successfully!";
    
    // Redirect back to the dashboard
    res.redirect('/dashboard');

  } catch (err) {
    console.error('Error updating profile:', err);
    req.session.errorMessage = "An error occurred while updating your profile.";
    res.redirect('/dashboard');
  }
});

// === HOTEL ROUTES ===

// Hotels Page Route (with Search)
app.get('/hotels', async (req, res) => {
  const { search } = req.query; 
  try {
    let query = 'SELECT * FROM hotel';
    const params = [];
    if (search) {
      query += ' WHERE name ILIKE $1 OR city ILIKE $1';
      params.push(`%${search}%`);
    }
    query += ' ORDER BY name ASC'; 
    const result = await pool.query(query, params);
    const hotels = result.rows;
    res.render('hotels', {
      title: 'Search Hotels',
      hotels: hotels,
      searchQuery: search || '' 
    });
  } catch (err) {
    console.error('Error fetching hotels:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Hotel Details Page Route
app.get('/hotels/:id', async (req, res, next) => {
  const hotelId = req.params.id;
  try {
    const hotelResult = await pool.query('SELECT * FROM hotel WHERE id = $1', [hotelId]);
    if (hotelResult.rows.length === 0) {
      return next(); 
    }
    const hotel = hotelResult.rows[0];
    const roomsResult = await pool.query('SELECT * FROM room WHERE hotel_id = $1', [hotelId]);
    const rooms = roomsResult.rows;
    res.render('hotel-details', {
      title: hotel.name,
      hotel: hotel,
      rooms: rooms,
      apiKey: process.env.GOOGLE_MAPS_API_KEY
    });
  } catch (err) {
    console.error('Error fetching hotel details:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// **** ADMIN ROUTES ****

// Admin Reports Page
app.get('/admin/reports', isAuth, isAdmin, async (req, res) => {
  try {
    const [revenueResult, bookingsResult, usersResult, hotelsResult] = await Promise.all([
      pool.query('SELECT SUM(total_price) AS total_revenue FROM booking'),
      pool.query('SELECT COUNT(*) AS total_bookings FROM booking'),
      pool.query('SELECT COUNT(*) AS total_users FROM "User"'),
      pool.query('SELECT COUNT(*) AS total_hotels FROM hotel')
    ]);

    const stats = {
      total_revenue: parseFloat(revenueResult.rows[0].total_revenue || 0),
      total_bookings: parseInt(bookingsResult.rows[0].total_bookings || 0),
      total_users: parseInt(usersResult.rows[0].total_users || 0),
      total_hotels: parseInt(hotelsResult.rows[0].total_hotels || 0)
    };
    
    res.render('admin-reports', {
      title: 'Admin: Reports',
      stats: stats
    });

  } catch (err) {
    console.error('Error fetching admin reports:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Show Manage Hotels Page
app.get('/admin/manage-hotels', isAuth, isAdmin, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM hotel ORDER BY name ASC');
    res.render('admin-hotels', {
      title: 'Admin: Manage Hotels',
      hotels: result.rows
    });
  } catch (err) {
    console.error('Error fetching hotels for admin:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Handle Add New Hotel Form
app.post('/admin/manage-hotels/add', isAuth, isAdmin, async (req, res) => {
  const { name, city, address, description, image_url, latitude, longitude } = req.body;
  try {
    await pool.query(
      `INSERT INTO hotel (name, city, address, description, image_url, latitude, longitude) 
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [name, city, address, description, image_url || null, latitude || null, longitude || null]
    );
    req.session.successMessage = "Hotel added successfully!";
    res.redirect('/admin/manage-hotels');
  } catch (err) {
    console.error('Error adding new hotel:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Handle Delete Hotel
app.post('/admin/manage-hotels/delete/:id', isAuth, isAdmin, async (req, res) => {
  const hotelId = req.params.id;
  const client = await pool.connect(); 
  try {
    await client.query('BEGIN'); 
    await client.query(
      `DELETE FROM booking 
       WHERE room_id IN (SELECT id FROM room WHERE hotel_id = $1)`, 
      [hotelId]
    );
    await client.query('DELETE FROM room WHERE hotel_id = $1', [hotelId]);
    await client.query('DELETE FROM hotel WHERE id = $1', [hotelId]);
    await client.query('COMMIT'); 
    req.session.successMessage = "Hotel and all associated rooms/bookings have been deleted.";
    res.redirect('/admin/manage-hotels');
  } catch (err) {
    await client.query('ROLLBACK'); 
    console.error('Error deleting hotel:', err);
    res.status(500).render('500', { title: "Error" });
  } finally {
    client.release(); 
  }
});

// Handle Edit Hotel (GET)
app.get('/admin/manage-hotels/edit/:id', isAuth, isAdmin, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query('SELECT * FROM hotel WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.redirect('/admin/manage-hotels');
    }
    res.render('admin-edit-hotel', {
      title: `Edit ${result.rows[0].name}`,
      hotel: result.rows[0]
    });
  } catch (err) {
    console.error('Error fetching hotel for edit:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// Handle Edit Hotel (POST)
app.post('/admin/manage-hotels/edit/:id', isAuth, isAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, city, address, description, image_url, latitude, longitude } = req.body;
  try {
    await pool.query(
      `UPDATE hotel 
       SET 
         name = $1, city = $2, address = $3, 
         description = $4, image_url = $5, latitude = $6, longitude = $7
       WHERE id = $8`,
      [name, city, address, description, image_url || null, latitude || null, longitude || null, id]
    );
    req.session.successMessage = "Hotel updated successfully!";
    res.redirect('/admin/manage-hotels');
  } catch (err) {
    console.error('Error updating hotel:', err);
    res.status(500).render('500', { title: "Error" });
  }
});

// 5. ERROR HANDLING & SERVER START
// ===============================

// 404 Not Found
app.use((req, res) => {
  res.status(404).render('404', { title: 'Not Found' });
});

// 500 Server Error
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('500', { title: 'Server Error' });
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});