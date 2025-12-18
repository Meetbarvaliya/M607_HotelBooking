StudentBookings - Full-Stack Hotel Booking Application

A complete, database-driven hotel booking platform built with Node.js, Express, EJS, and PostgreSQL. This application features user authentication, role-based access control (Admin/User), interactive Google Maps integration, real-time booking availability checks, and a comprehensive admin reporting dashboard.

📋 Prerequisites

Before you begin, ensure you have the following installed on your local machine:

Node.js (v14 or higher)

npm (comes with Node.js)

PostgreSQL (v12 or higher)

🚀 Getting Started

1. Clone the Project

git clone <your-repository-url>
cd hotel-booking-app


2. Install Dependencies

npm install


3. Setup Environment Variables

Create a file named .env in the root directory of the project and add the following configuration:

# Server Configuration
PORT=3000
SESSION_SECRET=your_random_secret_key_here

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=your_postgres_username
DB_PASSWORD=your_postgres_password
DB_NAME=Hotel_DB

# External APIs
GOOGLE_MAPS_API_KEY=your_google_maps_api_key


🗄️ Database Setup

1. Create the Database

Open your PostgreSQL terminal (psql) or a tool like pgAdmin/DBeaver and create a new database:

CREATE DATABASE "Hotel_DB";


2. Run the Setup Script

Execute the provided setup.sql script within your new database. This will create the following tables:

"User" (Handles accounts and roles)

hotel (Stores property details and coordinates)

room (Stores room types and pricing)

booking (Handles reservations and availability)

🛠️ Running the Application

Development Mode (with Auto-Reload)

If you have nodemon installed:

npm run dev


Standard Mode

node app.js


The application will be accessible at: http://localhost:3000

👑 Setting up an Admin Account

To access the "Reports" and "Manage Hotels" sections, you must promote a registered user to Admin status:

Register an account on the website (e.g., using admin@gmail.com).

Run the following SQL query in your database tool:

UPDATE "User" SET role = 'ADMIN' WHERE email = 'admin@gmail.com';


Log out and log back in to see the administrative links.

🌟 Key Features

Smart Filtering: Search for hotels by name or city.

Conflict Prevention: The system automatically blocks bookings if the room is already reserved for the selected dates.

Admin Dashboard: Real-time analytics showing total revenue, bookings, and user counts.

Interactive Maps: Visualizes hotel locations using the Google Maps API.

Profile Management: Users can update their personal details from their dashboard.

📦 Tech Stack

Backend: Node.js, Express.js

Database: PostgreSQL

Templating: EJS (Embedded JavaScript)

Authentication: Bcrypt.js (Hashing), Express-Session
