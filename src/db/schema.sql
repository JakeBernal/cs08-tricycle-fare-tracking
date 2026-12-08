-- CS08: Tricycle Fare Tracking System
-- Course: ELEC 3 - Node.js
-- Contributor: JesseZero2
-- Responsibility: Member 1 - Database and Backend Core
-- Date: December 5, 2026
-- Description: MySQL database schema

-- Database is selected through the application configuration.

-- =========================================
-- 1. USERS TABLE
-- =========================================

CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,

    role ENUM('passenger', 'admin')
        NOT NULL DEFAULT 'passenger',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
);

-- =========================================
-- 2. FARE SETTINGS TABLE
-- =========================================

CREATE TABLE IF NOT EXISTS fare_settings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    base_fare DECIMAL(10,2) NOT NULL,
    included_km DECIMAL(8,3) NOT NULL,
    rate_per_km DECIMAL(10,2) NOT NULL,
    minimum_fare DECIMAL(10,2) NOT NULL,

    student_discount DECIMAL(5,2) NOT NULL DEFAULT 0,
    senior_discount DECIMAL(5,2) NOT NULL DEFAULT 0,
    pwd_discount DECIMAL(5,2) NOT NULL DEFAULT 0,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    updated_by INT UNSIGNED NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    CHECK (base_fare >= 0),
    CHECK (included_km >= 0),
    CHECK (rate_per_km >= 0),
    CHECK (minimum_fare >= 0),
    CHECK (student_discount BETWEEN 0 AND 100),
    CHECK (senior_discount BETWEEN 0 AND 100),
    CHECK (pwd_discount BETWEEN 0 AND 100)
);

-- =========================================
-- 3. ROUTE HISTORY TABLE
-- =========================================

CREATE TABLE IF NOT EXISTS route_history (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    user_id INT UNSIGNED NOT NULL,

    origin_name VARCHAR(255) NOT NULL,
    destination_name VARCHAR(255) NOT NULL,

    origin_lat DECIMAL(10,7) NOT NULL,
    origin_lon DECIMAL(10,7) NOT NULL,

    destination_lat DECIMAL(10,7) NOT NULL,
    destination_lon DECIMAL(10,7) NOT NULL,

    distance_km DECIMAL(10,3) NOT NULL,
    duration_seconds INT UNSIGNED DEFAULT 0,

    route_geometry JSON NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CHECK (distance_km >= 0),
    CHECK (origin_lat BETWEEN -90 AND 90),
    CHECK (destination_lat BETWEEN -90 AND 90),
    CHECK (origin_lon BETWEEN -180 AND 180),
    CHECK (destination_lon BETWEEN -180 AND 180)
);

-- =========================================
-- 4. FARE CALCULATIONS TABLE
-- =========================================

CREATE TABLE IF NOT EXISTS fare_calculations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    user_id INT UNSIGNED NOT NULL,
    route_id INT UNSIGNED NOT NULL,
    fare_setting_id INT UNSIGNED NOT NULL,

    discount_type ENUM(
        'none',
        'student',
        'senior',
        'pwd'
    ) NOT NULL DEFAULT 'none',

    base_fare DECIMAL(10,2) NOT NULL,
    additional_charge DECIMAL(10,2) NOT NULL DEFAULT 0,
    subtotal DECIMAL(10,2) NOT NULL,
    discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,

    minimum_fare_applied BOOLEAN NOT NULL DEFAULT FALSE,

    total_fare DECIMAL(10,2) NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (route_id)
        REFERENCES route_history(id)
        ON DELETE CASCADE,

    FOREIGN KEY (fare_setting_id)
        REFERENCES fare_settings(id)
        ON DELETE RESTRICT,

    CHECK (base_fare >= 0),
    CHECK (additional_charge >= 0),
    CHECK (subtotal >= 0),
    CHECK (discount_amount >= 0),
    CHECK (total_fare >= 0)
);

-- =========================================
-- 5. ACTIVITY LOGS TABLE
-- =========================================

CREATE TABLE IF NOT EXISTS activity_logs (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    user_id INT UNSIGNED NULL,

    action VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE SET NULL
);
