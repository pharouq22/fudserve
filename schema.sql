-- ============================================================
-- FUDSERVE DATABASE SCHEMA
-- PostgreSQL
-- Run: psql -U postgres -d fudserve_db -f schema.sql
-- ============================================================

-- Create database (run this separately as superuser if needed)
-- CREATE DATABASE fudserve_db;

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id          SERIAL PRIMARY KEY,
    full_name   VARCHAR(150)        NOT NULL,
    email       VARCHAR(255)        UNIQUE NOT NULL,
    phone       VARCHAR(20)         NOT NULL,
    university_id VARCHAR(50)       NOT NULL,
    role        VARCHAR(10)         NOT NULL CHECK (role IN ('student', 'provider')),
    password    VARCHAR(255)        NOT NULL,   -- bcrypt hash
    created_at  TIMESTAMP           DEFAULT NOW()
);

-- ============================================================
-- SERVICES TABLE (providers list their services)
-- ============================================================
CREATE TABLE IF NOT EXISTS services (
    id              SERIAL PRIMARY KEY,
    provider_id     INT             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    service_title   VARCHAR(150)    NOT NULL,
    category        VARCHAR(100)    NOT NULL,
    description     TEXT,
    location        VARCHAR(200),
    price           VARCHAR(100),              -- e.g. "₦500 - ₦2000"
    phone           VARCHAR(20),
    avg_rating      NUMERIC(3,2)    DEFAULT 0, -- computed from reviews
    created_at      TIMESTAMP       DEFAULT NOW()
);

-- ============================================================
-- BOOKINGS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS bookings (
    id              SERIAL PRIMARY KEY,
    student_id      INT             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id     INT             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    service_id      INT             NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    booking_date    DATE            NOT NULL,
    booking_time    TIME            NOT NULL,
    status          VARCHAR(10)     NOT NULL DEFAULT 'Pending'
                                    CHECK (status IN ('Pending', 'Accepted', 'Rejected')),
    created_at      TIMESTAMP       DEFAULT NOW(),

    -- Prevent double-booking same provider at same slot
    UNIQUE (provider_id, booking_date, booking_time)
);

-- ============================================================
-- REVIEWS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS reviews (
    id          SERIAL PRIMARY KEY,
    booking_id  INT             NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    student_id  INT             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    service_id  INT             NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    rating      INT             NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMP       DEFAULT NOW(),

    UNIQUE (booking_id)   -- one review per booking
);

-- ============================================================
-- INDEXES for common query patterns
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_services_provider    ON services(provider_id);
CREATE INDEX IF NOT EXISTS idx_bookings_student     ON bookings(student_id);
CREATE INDEX IF NOT EXISTS idx_bookings_provider    ON bookings(provider_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status      ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_reviews_service      ON reviews(service_id);

-- ============================================================
-- VIEW: services with provider name + avg rating (handy)
-- ============================================================
CREATE OR REPLACE VIEW services_view AS
    SELECT
        s.id,
        s.provider_id,
        u.full_name     AS provider_name,
        u.phone         AS provider_phone,
        s.service_title,
        s.category,
        s.description,
        s.location,
        s.price,
        s.phone         AS service_phone,
        COALESCE(AVG(r.rating), 0)::NUMERIC(3,2) AS avg_rating,
        COUNT(r.id)     AS review_count,
        s.created_at
    FROM services s
    JOIN users u ON s.provider_id = u.id
    LEFT JOIN reviews r ON r.service_id = s.id
    GROUP BY s.id, u.full_name, u.phone;