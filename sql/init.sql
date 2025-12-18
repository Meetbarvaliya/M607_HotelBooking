-- Drop tables in reverse order of dependency to avoid errors
DROP TABLE IF EXISTS booking;
DROP TABLE IF EXISTS room;
DROP TABLE IF EXISTS hotel;
DROP TABLE IF EXISTS "User";

-- Create the "User" table (quoted because 'USER' is a reserved keyword)
CREATE TABLE "User" (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'USER', -- Can be 'USER' or 'ADMIN'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the 'hotel' table (lowercase)
CREATE TABLE hotel (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    address VARCHAR(255),
    city VARCHAR(100),
    image_url VARCHAR(255),
    latitude DECIMAL(10, 8), -- For Google Maps
    longitude DECIMAL(11, 8), -- For Google Maps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create the 'room' table (lowercase)
CREATE TABLE room (
    id SERIAL PRIMARY KEY,
    hotel_id INT NOT NULL,
    room_type VARCHAR(100) NOT NULL,
    price_per_night DECIMAL(10, 2) NOT NULL,
    capacity INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Define the foreign key relationship
    FOREIGN KEY (hotel_id) REFERENCES hotel(id)
);

-- Create the 'booking' table (lowercase)
CREATE TABLE booking (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL,
    room_id INT NOT NULL,
    check_in_date DATE NOT NULL,
    check_out_date DATE NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Define foreign key relationships
    FOREIGN KEY (user_id) REFERENCES "User"(id),
    FOREIGN KEY (room_id) REFERENCES room(id)
);

-- --- SAMPLE DATA ---

-- Insert sample hotels
INSERT INTO hotel (name, description, address, city, image_url, latitude, longitude)
VALUES 
(
    'The Grand Hotel', 
    'A lovely hotel in the city center of London, offering stunning views and world-class service.', 
    '123 Main Street', 
    'London', 
    'https://placehold.co/600x400/34495e/FFFFFF?text=Grand+Hotel', 
    51.509865, 
    -0.118092
),
(
    'Beachside Bungalows', 
    'A relaxing getaway right on the sunny beaches of Miami. Perfect for a family vacation.', 
    '456 Ocean Drive', 
    'Miami', 
    'https://placehold.co/600x400/3498db/FFFFFF?text=Beachside+Bungalows', 
    25.761681, 
    -80.191788
);

-- Insert sample rooms
INSERT INTO room (hotel_id, room_type, price_per_night, capacity)
VALUES 
(1, 'Standard Double', 150.00, 2),
(1, 'Deluxe Suite', 320.00, 4),
(2, 'Beach View Single', 210.00, 1),
(2, 'Oceanfront King', 350.00, 2);

-- --- END OF SCRIPT ---