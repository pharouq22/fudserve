"""
FUDSERVE Backend
Flask + PostgreSQL

Run:
    pip install -r requirements.txt
    cp .env.example .env   # fill in your DB credentials
    python app.py
"""

import os
import bcrypt
import psycopg2
import psycopg2.extras
import jwt
from flask import Flask, request, jsonify, session
from flask_cors import CORS
from dotenv import load_dotenv
from functools import wraps
from datetime import date, time, timedelta, datetime
import json
from decimal import Decimal

# Load .env from backend directory
backend_dir = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(backend_dir, '.env'))

app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "dev-secret-change-in-production")
JWT_SECRET = os.getenv("JWT_SECRET", "dev-jwt-secret-change-in-production")

# Allow requests from the frontend (adjust origin in production)
CORS(app, supports_credentials=True, origins=[
    "http://localhost",
    "http://127.0.0.1",
    "http://localhost:5500",   # VS Code Live Server
    "http://127.0.0.1:5500",
])


# ============================================================
# DATABASE CONNECTION
# ============================================================

def get_db():
    """Open a new DB connection for this request."""
    return psycopg2.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=os.getenv("DB_PORT", 5432),
        dbname=os.getenv("DB_NAME", "fudserve_db"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASSWORD", ""),
        cursor_factory=psycopg2.extras.RealDictCursor,
    )


def query(sql, params=(), fetchone=False, fetchall=False, commit=False):
    """
    Small helper so every route doesn't repeat try/finally.
    Returns:
        - dict/None  when fetchone=True
        - list       when fetchall=True
        - lastrowid  when commit=True (INSERT/UPDATE/DELETE)
    """
    conn = get_db()
    try:
        cur = conn.cursor()
        cur.execute(sql, params)
        if commit:
            conn.commit()
            # Return the id of the last inserted row if available
            try:
                return cur.fetchone()
            except Exception:
                return None
        if fetchone:
            return cur.fetchone()
        if fetchall:
            return cur.fetchall()
    finally:
        conn.close()


# ============================================================
# HELPERS
# ============================================================

def serialize(obj):
    """Make date/time JSON-serializable."""
    if isinstance(obj, (date, time)):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    raise TypeError(f"Type {type(obj)} not serializable")


def login_required(f):
    """Decorator: reject requests without valid JWT token."""
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:]
        
        if not token:
            return jsonify({"error": "Not authenticated"}), 401
        
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            request.user_id = payload["user_id"]
            request.user_role = payload["role"]
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Token expired"}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Invalid token"}), 401
        
        return f(*args, **kwargs)
    return decorated


def role_required(*roles):
    """Decorator: reject if user doesn't have the right role."""
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            if not hasattr(request, 'user_role') or request.user_role not in roles:
                return jsonify({"error": "Forbidden"}), 403
            return f(*args, **kwargs)
        return decorated
    return decorator


# ============================================================
# AUTH ROUTES
# ============================================================

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json()

    # Basic validation
    required = ["fullName", "email", "phoneNumber", "universityId", "role", "password"]
    for field in required:
        if not data.get(field, "").strip():
            return jsonify({"error": f"{field} is required"}), 400

    if data["role"] not in ("student", "provider"):
        return jsonify({"error": "Role must be student or provider"}), 400

    # Check duplicate email
    existing = query(
        "SELECT id FROM users WHERE email = %s",
        (data["email"].lower().strip(),),
        fetchone=True,
    )
    if existing:
        return jsonify({"error": "Email already registered"}), 409

    # Hash password
    hashed = bcrypt.hashpw(
        data["password"].encode(), bcrypt.gensalt()
    ).decode()

    row = query(
        """
        INSERT INTO users (full_name, email, phone, university_id, role, password)
        VALUES (%s, %s, %s, %s, %s, %s)
        RETURNING id
        """,
        (
            data["fullName"].strip(),
            data["email"].lower().strip(),
            data["phoneNumber"].strip(),
            data["universityId"].strip(),
            data["role"],
            hashed,
        ),
        commit=True,
    )

    return jsonify({"message": "Registration successful", "id": row["id"]}), 201


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json()
    email = data.get("email", "").lower().strip()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({"error": "Email and password required"}), 400

    user = query(
        "SELECT * FROM users WHERE email = %s",
        (email,),
        fetchone=True,
    )

    if not user or not bcrypt.checkpw(password.encode(), user["password"].encode()):
        return jsonify({"error": "Invalid email or password"}), 401

    # Generate JWT token
    token = jwt.encode(
        {
            "user_id": user["id"],
            "role": user["role"],
            "exp": datetime.now() + timedelta(days=7)
        },
        JWT_SECRET,
        algorithm="HS256"
    )

    return jsonify({
        "message":   "Login successful",
        "token":     token,
        "user": {
            "id":        user["id"],
            "fullName":  user["full_name"],
            "email":     user["email"],
            "phone":     user["phone"],
            "role":      user["role"],
        }
    })


@app.route("/api/logout", methods=["POST"])
def logout():
    # JWT tokens are stateless, no server-side logout needed
    return jsonify({"message": "Logged out"})


@app.route("/api/me", methods=["GET"])
@login_required
def me():
    """Return current logged-in user info (used on dashboard load)."""
    user = query(
        "SELECT id, full_name, email, phone, university_id, role FROM users WHERE id = %s",
        (request.user_id,),
        fetchone=True,
    )
    if not user:
        return jsonify({"error": "User not found"}), 404

    return jsonify(dict(user))


# ============================================================
# SERVICES ROUTES
# ============================================================

@app.route("/api/services", methods=["GET"])
def get_services():
    """All services (students browse this)."""
    try:
        services = query(
            "SELECT * FROM services_view ORDER BY created_at DESC",
            fetchall=True,
        )
        return jsonify([
            json.loads(json.dumps(dict(s), default=serialize)) for s in services
        ])
    except Exception as e:
        print(f"Error fetching services: {e}")
        return jsonify({"error": f"Failed to fetch services: {str(e)}"}), 500


@app.route("/api/services", methods=["POST"])
@login_required
@role_required("provider")
def add_service():
    data = request.get_json()

    if not data.get("serviceTitle") or not data.get("category"):
        return jsonify({"error": "Service name and category are required"}), 400

    row = query(
        """
        INSERT INTO services (provider_id, service_title, category, description, location, price, phone)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
        RETURNING id
        """,
        (
            request.user_id,
            data["serviceTitle"].strip(),
            data["category"].strip(),
            data.get("description", "").strip(),
            data.get("location", "").strip(),
            data.get("price", "").strip(),
            data.get("phone", "").strip(),
        ),
        commit=True,
    )

    return jsonify({"message": "Service added", "id": row["id"]}), 201


@app.route("/api/services/<int:service_id>", methods=["DELETE"])
@login_required
@role_required("provider")
def delete_service(service_id):
    # Make sure the provider owns this service
    service = query(
        "SELECT id FROM services WHERE id = %s AND provider_id = %s",
        (service_id, request.user_id),
        fetchone=True,
    )
    if not service:
        return jsonify({"error": "Service not found or not yours"}), 404

    query(
        "DELETE FROM services WHERE id = %s",
        (service_id,),
        commit=True,
    )
    return jsonify({"message": "Service deleted"})


# ============================================================
# BOOKINGS ROUTES
# ============================================================

@app.route("/api/bookings", methods=["POST"])
@login_required
@role_required("student")
def create_booking():
    data = request.get_json()

    service_id   = data.get("serviceId")
    booking_date = data.get("bookingDate")
    booking_time = data.get("bookingTime")

    if not service_id or not booking_date or not booking_time:
        return jsonify({"error": "serviceId, bookingDate and bookingTime are required"}), 400

    # Get service to find provider
    service = query(
        "SELECT id, provider_id FROM services WHERE id = %s",
        (service_id,),
        fetchone=True,
    )
    if not service:
        return jsonify({"error": "Service not found"}), 404

    # Prevent double-booking (DB UNIQUE constraint also protects this)
    conflict = query(
        """
        SELECT id FROM bookings
        WHERE provider_id = %s
          AND booking_date = %s
          AND booking_time = %s
          AND status != 'Rejected'
        """,
        (service["provider_id"], booking_date, booking_time),
        fetchone=True,
    )
    if conflict:
        return jsonify({
            "error": "Provider already booked at this date and time. Choose another slot."
        }), 409

    row = query(
        """
        INSERT INTO bookings (student_id, provider_id, service_id, booking_date, booking_time)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING id
        """,
        (
            request.user_id,
            service["provider_id"],
            service_id,
            booking_date,
            booking_time,
        ),
        commit=True,
    )

    return jsonify({"message": "Booking submitted", "id": row["id"]}), 201


@app.route("/api/bookings/mine", methods=["GET"])
@login_required
def my_bookings():
    """Student: their own booking history."""
    bookings = query(
        """
        SELECT b.id, b.booking_date, b.booking_time, b.status,
               s.service_title, u.full_name AS provider_name,
               r.rating, r.comment
        FROM bookings b
        JOIN services s ON b.service_id = s.id
        JOIN users u ON b.provider_id = u.id
        LEFT JOIN reviews r ON r.booking_id = b.id
        WHERE b.student_id = %s
        ORDER BY b.created_at DESC
        """,
        (request.user_id,),
        fetchall=True,
    )
    return jsonify([
        json.loads(json.dumps(dict(b), default=serialize)) for b in bookings
    ])


@app.route("/api/bookings/requests", methods=["GET"])
@login_required
@role_required("provider")
def booking_requests():
    """Provider: pending requests for their services."""
    bookings = query(
        """
        SELECT b.id, b.booking_date, b.booking_time, b.status,
               s.service_title,
               u.full_name AS student_name, u.email AS student_email, u.phone AS student_phone
        FROM bookings b
        JOIN services s ON b.service_id = s.id
        JOIN users u ON b.student_id = u.id
        WHERE b.provider_id = %s AND b.status = 'Pending'
        ORDER BY b.booking_date ASC, b.booking_time ASC
        """,
        (request.user_id,),
        fetchall=True,
    )
    return jsonify([
        json.loads(json.dumps(dict(b), default=serialize)) for b in bookings
    ])


@app.route("/api/bookings/history", methods=["GET"])
@login_required
@role_required("provider")
def booking_history():
    """Provider: accepted/rejected bookings."""
    bookings = query(
        """
        SELECT b.id, b.booking_date, b.booking_time, b.status,
               s.service_title,
               u.full_name AS student_name, u.email AS student_email, u.phone AS student_phone
        FROM bookings b
        JOIN services s ON b.service_id = s.id
        JOIN users u ON b.student_id = u.id
        WHERE b.provider_id = %s AND b.status != 'Pending'
        ORDER BY b.created_at DESC
        """,
        (request.user_id,),
        fetchall=True,
    )
    return jsonify([
        json.loads(json.dumps(dict(b), default=serialize)) for b in bookings
    ])


@app.route("/api/bookings/<int:booking_id>/status", methods=["PATCH"])
@login_required
@role_required("provider")
def update_booking_status(booking_id):
    data = request.get_json()
    new_status = data.get("status")

    if new_status not in ("Accepted", "Rejected"):
        return jsonify({"error": "Status must be Accepted or Rejected"}), 400

    # Make sure this booking belongs to this provider
    booking = query(
        "SELECT id FROM bookings WHERE id = %s AND provider_id = %s",
        (booking_id, request.user_id),
        fetchone=True,
    )
    if not booking:
        return jsonify({"error": "Booking not found"}), 404

    query(
        "UPDATE bookings SET status = %s WHERE id = %s",
        (new_status, booking_id),
        commit=True,
    )
    return jsonify({"message": f"Booking {new_status}"})


@app.route("/api/bookings/<int:booking_id>", methods=["DELETE"])
@login_required
@role_required("student")
def delete_booking(booking_id):
    booking = query(
        "SELECT id FROM bookings WHERE id = %s AND student_id = %s",
        (booking_id, request.user_id),
        fetchone=True,
    )
    if not booking:
        return jsonify({"error": "Booking not found"}), 404

    query("DELETE FROM bookings WHERE id = %s", (booking_id,), commit=True)
    return jsonify({"message": "Booking deleted"})


# ============================================================
# REVIEWS ROUTE
# ============================================================

@app.route("/api/reviews", methods=["POST"])
@login_required
@role_required("student")
def submit_review():
    data = request.get_json()
    booking_id = data.get("bookingId")
    rating     = data.get("rating")
    comment    = data.get("comment", "").strip()

    if not booking_id or not rating:
        return jsonify({"error": "bookingId and rating are required"}), 400

    if not (1 <= int(rating) <= 5):
        return jsonify({"error": "Rating must be 1–5"}), 400

    # Confirm the booking belongs to this student and is Accepted
    booking = query(
        "SELECT id, service_id FROM bookings WHERE id = %s AND student_id = %s AND status = 'Accepted'",
        (booking_id, request.user_id),
        fetchone=True,
    )
    if not booking:
        return jsonify({"error": "Booking not found or not yet accepted"}), 404

    # Check not already reviewed
    existing = query(
        "SELECT id FROM reviews WHERE booking_id = %s",
        (booking_id,),
        fetchone=True,
    )
    if existing:
        return jsonify({"error": "Already reviewed"}), 409

    query(
        """
        INSERT INTO reviews (booking_id, student_id, service_id, rating, comment)
        VALUES (%s, %s, %s, %s, %s)
        """,
        (booking_id, request.user_id, booking["service_id"], int(rating), comment),
        commit=True,
    )

    # Update avg_rating on the service
    query(
        """
        UPDATE services
        SET avg_rating = (
            SELECT ROUND(AVG(rating)::NUMERIC, 2) FROM reviews WHERE service_id = %s
        )
        WHERE id = %s
        """,
        (booking["service_id"], booking["service_id"]),
        commit=True,
    )

    return jsonify({"message": "Review submitted"}), 201


# ============================================================
# BOOKING COUNT (for dashboard stat card)
# ============================================================

@app.route("/api/bookings/count", methods=["GET"])
@login_required
def booking_count():
    user_id = request.user_id
    role    = request.user_role

    if role == "student":
        row = query(
            "SELECT COUNT(*) AS cnt FROM bookings WHERE student_id = %s",
            (user_id,),
            fetchone=True,
        )
    else:
        row = query(
            "SELECT COUNT(*) AS cnt FROM bookings WHERE provider_id = %s",
            (user_id,),
            fetchone=True,
        )

    return jsonify({"count": row["cnt"]})


# ============================================================
# RUN
# ============================================================

if __name__ == "__main__":
    debug = os.getenv("DEBUG", "True").lower() == "true"
    app.run(debug=debug, port=5000)