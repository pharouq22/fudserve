const API_URL = "http://127.0.0.1:5000/api";


// ============================================================
// HELPER FUNCTIONS
// ============================================================

function clean(value) {
  return String(value || "").trim();
}


function normalizeEmail(value) {
  return clean(value).toLowerCase();
}


function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


// ============================================================
// TOAST / MESSAGE
// ============================================================

function showMessage(message, type = "ok") {
  const toast = document.getElementById("toast");

  if (!toast) {
    alert(message);
    return;
  }

  toast.textContent = message;
  toast.className = "toast";

  if (type === "error") {
    toast.classList.add("toast-error");
  } else {
    toast.classList.add("toast-ok");
  }

  toast.style.display = "block";

  setTimeout(() => {
    toast.style.display = "none";
  }, 3000);
}


// ============================================================
// JWT TOKEN
// ============================================================

function saveToken(token) {
  localStorage.setItem("fudserve_token", token);
}


function getToken() {
  return localStorage.getItem("fudserve_token");
}


function removeToken() {
  localStorage.removeItem("fudserve_token");
}


// ============================================================
// API REQUEST HELPER
// ============================================================

async function apiRequest(endpoint, options = {}) {

  const token = getToken();

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers
    });

    let data = {};

    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }

    if (!response.ok) {

      if (response.status === 401) {
        removeToken();
      }

      throw new Error(
        data.error || `Request failed with status ${response.status}`
      );
    }

    return data;

  } catch (error) {

    console.error("API Error:", error);

    if (
      error.message.includes("Failed to fetch") ||
      error.name === "TypeError"
    ) {
      throw new Error(
        "Cannot connect to the FUDSERVE server. Make sure Flask is running on http://127.0.0.1:5000"
      );
    }

    throw error;
  }
}


// ============================================================
// GET CURRENT USER
// ============================================================

async function getCurrentUser() {

  const token = getToken();

  if (!token) {
    return null;
  }

  try {

    const user = await apiRequest("/me");

    return user;

  } catch (error) {

    console.error("Could not get current user:", error);

    removeToken();

    return null;
  }
}


// ============================================================
// REGISTER
// ============================================================

const registerForm = document.getElementById("registerForm");

if (registerForm) {

  registerForm.addEventListener("submit", async function (e) {

    e.preventDefault();

    const fullName = clean(
      document.getElementById("fullName")?.value
    );

    const email = normalizeEmail(
      document.getElementById("email")?.value
    );

    const phoneNumber = clean(
      document.getElementById("phoneNumber")?.value
    );

    const universityId = clean(
      document.getElementById("universityId")?.value
    );

    const role = clean(
      document.getElementById("role")?.value
    );

    const password = clean(
      document.getElementById("password")?.value
    );


    // VALIDATION

    if (
      !fullName ||
      !email ||
      !phoneNumber ||
      !universityId ||
      !role ||
      !password
    ) {
      showMessage("Please fill all fields", "error");
      return;
    }


    if (!email.includes("@")) {
      showMessage("Please enter a valid email address", "error");
      return;
    }


    if (role !== "student" && role !== "provider") {
      showMessage("Please select a valid role", "error");
      return;
    }


    if (password.length < 4) {
      showMessage(
        "Password should be at least 4 characters",
        "error"
      );
      return;
    }


    // DISABLE BUTTON WHILE REQUEST IS PROCESSING

    const button = registerForm.querySelector("button");

    if (button) {
      button.disabled = true;
      button.textContent = "Creating Account...";
    }


    try {

      const result = await apiRequest("/register", {

        method: "POST",

        body: JSON.stringify({

          fullName: fullName,
          email: email,
          phoneNumber: phoneNumber,
          universityId: universityId,
          role: role,
          password: password

        })

      });


      showMessage(
        result.message || "Registration successful"
      );


      // Clear form

      registerForm.reset();


      // Go to login page

      setTimeout(() => {
        window.location.href = "login.html";
      }, 1200);


    } catch (error) {

      showMessage(error.message, "error");

    } finally {

      if (button) {
        button.disabled = false;
        button.textContent = "Create Account";
      }

    }

  });
}


// ============================================================
// LOGIN
// ============================================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {

  loginForm.addEventListener("submit", async function (e) {

    e.preventDefault();


    const email = normalizeEmail(
      document.getElementById("loginEmail")?.value
    );

    const password = clean(
      document.getElementById("loginPassword")?.value
    );


    if (!email || !password) {

      showMessage(
        "Email and password are required",
        "error"
      );

      return;
    }


    const button = loginForm.querySelector("button");

    if (button) {
      button.disabled = true;
      button.textContent = "Logging in...";
    }


    try {

      const result = await apiRequest("/login", {

        method: "POST",

        body: JSON.stringify({

          email: email,
          password: password

        })

      });


      // Save ONLY the JWT token

      saveToken(result.token);


      showMessage(
        result.message || "Login successful"
      );


      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 800);


    } catch (error) {

      showMessage(error.message, "error");

    } finally {

      if (button) {
        button.disabled = false;
        button.textContent = "Login";
      }

    }

  });
}


// ============================================================
// DASHBOARD
// ============================================================

async function initializeDashboard() {

  const welcomeText = document.getElementById("welcomeText");

  if (!welcomeText) {
    return;
  }


  const loggedInUser = await getCurrentUser();


  // NO LOGIN

  if (!loggedInUser) {

    window.location.href = "login.html";

    return;
  }


  // WELCOME MESSAGE

  welcomeText.textContent =
    `Welcome, ${loggedInUser.full_name}`;


  // ACCOUNT TYPE

  const userRole = document.getElementById("userRole");

  if (userRole) {

    userRole.textContent =
      loggedInUser.role.charAt(0).toUpperCase() +
      loggedInUser.role.slice(1);

  }


  // HIDE ALL DASHBOARD SECTIONS

  hideAllSections();


  // SET MENU

  setupDashboardMenu(loggedInUser.role);


  // GET BOOKING COUNT

  await updateBookingCount();


  // PROVIDER

  if (loggedInUser.role === "provider") {

    await displayProviderServices();

    await displayProviderBookings();

    await displayProviderHistory();

  }


  // STUDENT

  if (loggedInUser.role === "student") {

    await displayProviderServices();

    await displayStudentBookings();

  }

}


// Run dashboard initialization

if (document.getElementById("welcomeText")) {

  document.addEventListener(
    "DOMContentLoaded",
    initializeDashboard
  );

}


// ============================================================
// HIDE ALL DASHBOARD SECTIONS
// ============================================================

function hideAllSections() {

  const sections = [

    "providerFormBox",
    "studentServiceBox",
    "studentHistoryBox",
    "providerBookingBox",
    "providerHistoryBox"

  ];


  sections.forEach(id => {

    const section = document.getElementById(id);

    if (section) {
      section.style.display = "none";
    }

  });

}


// ============================================================
// DASHBOARD MENU
// ============================================================

function setupDashboardMenu(role) {

  const providerMenu =
    document.getElementById("providerMenu");

  const studentMenu =
    document.getElementById("studentMenu");

  const menuTitle =
    document.getElementById("menuTitle");


  if (role === "student") {

    if (studentMenu) {
      studentMenu.style.display = "block";
    }

    if (providerMenu) {
      providerMenu.style.display = "none";
    }

    if (menuTitle) {
      menuTitle.textContent = "Student Menu";
    }

  }


  if (role === "provider") {

    if (providerMenu) {
      providerMenu.style.display = "block";
    }

    if (studentMenu) {
      studentMenu.style.display = "none";
    }

    if (menuTitle) {
      menuTitle.textContent = "Provider Menu";
    }

  }

}


// ============================================================
// SHOW SECTION
// ============================================================

function showSection(sectionId) {

  const sections = [

    "providerFormBox",
    "studentServiceBox",
    "studentHistoryBox",
    "providerBookingBox",
    "providerHistoryBox"

  ];


  sections.forEach(id => {

    const section = document.getElementById(id);

    if (section) {
      section.style.display = "none";
    }

  });


  const selected =
    document.getElementById(sectionId);

  if (selected) {
    selected.style.display = "block";
  }


  const sideMenu =
    document.getElementById("sideMenu");

  if (sideMenu) {
    sideMenu.classList.remove("open");
  }


  // Refresh data when section is opened

  if (sectionId === "studentServiceBox") {
    displayProviderServices();
  }


  if (sectionId === "studentHistoryBox") {
    displayStudentBookings();
  }


  if (sectionId === "providerBookingBox") {
    displayProviderBookings();
  }


  if (sectionId === "providerHistoryBox") {
    displayProviderHistory();
  }

}


// ============================================================
// TOGGLE SIDE MENU
// ============================================================

function toggleMenu() {

  const menu =
    document.getElementById("sideMenu");

  if (menu) {
    menu.classList.toggle("open");
  }

}


// ============================================================
// ADD PROVIDER SERVICE
// ============================================================

async function addProviderService() {

  const loggedInUser =
    await getCurrentUser();


  if (
    !loggedInUser ||
    loggedInUser.role !== "provider"
  ) {

    showMessage(
      "Only providers can add services",
      "error"
    );

    return;
  }


  const serviceTitle = clean(
    document.getElementById("serviceTitle")?.value
  );

  const category = clean(
    document.getElementById("serviceCategory")?.value
  );

  const description = clean(
    document.getElementById("serviceDescription")?.value
  );

  const location = clean(
    document.getElementById("location")?.value
  );

  const price = clean(
    document.getElementById("servicePrice")?.value
  );

  const phone = clean(
    document.getElementById("phoneNumber")?.value
  ) || loggedInUser.phone;


  if (
    !serviceTitle ||
    !category ||
    !location ||
    !price ||
    !phone
  ) {

    showMessage(
      "Please fill service name, category, location, price and phone number",
      "error"
    );

    return;
  }


  try {

    const result = await apiRequest("/services", {

      method: "POST",

      body: JSON.stringify({

        serviceTitle: serviceTitle,
        category: category,
        description: description,
        location: location,
        price: price,
        phone: phone

      })

    });


    showMessage(
      result.message || "Service added successfully"
    );


    // Clear fields

    [
      "serviceTitle",
      "serviceCategory",
      "serviceDescription",
      "location",
      "servicePrice",
      "phoneNumber"

    ].forEach(id => {

      const field =
        document.getElementById(id);

      if (field) {
        field.value = "";
      }

    });


    // Refresh services

    await displayProviderServices();

    await updateBookingCount();


  } catch (error) {

    showMessage(
      error.message,
      "error"
    );

  }

}


// ============================================================
// DISPLAY SERVICES
// ============================================================

async function displayProviderServices() {

  const providerList =
    document.getElementById("providerList");

  if (!providerList) {
    return;
  }


  providerList.innerHTML =
    "<p>Loading services...</p>";


  try {

    const services =
      await apiRequest("/services");


    providerList.innerHTML = "";


    if (!services || services.length === 0) {

      providerList.innerHTML =
        "<p>No service has been added by providers yet.</p>";

      return;
    }


    const loggedInUser =
      await getCurrentUser();


    services.forEach(service => {

      const isOwner =
        loggedInUser &&
        loggedInUser.role === "provider" &&
        Number(service.provider_id) ===
        Number(loggedInUser.id);


      const serviceId =
        service.id;


      const providerName =
        service.provider_name ||
        service.full_name ||
        "Unknown Provider";


      const category =
        service.category ||
        "Not stated";


      const description =
        service.description ||
        "No description";


      const location =
        service.location ||
        "Not stated";


      const price =
        service.price ||
        "Not stated";


      const phone =
        service.phone ||
        "No phone number";


      const rating =
        service.avg_rating ||
        "No rating yet";


      providerList.innerHTML += `

        <div class="box">

          <h3>
            ${escapeHTML(service.service_title)}
          </h3>

          <p>
            <b>Provider:</b>
            ${escapeHTML(providerName)}
          </p>

          <p>
            <b>Category:</b>
            ${escapeHTML(category)}
          </p>

          <p>
            <b>Description:</b>
            ${escapeHTML(description)}
          </p>

          <p>
            <b>Location:</b>
            ${escapeHTML(location)}
          </p>

          <p>
            <b>Price:</b>
            ${escapeHTML(price)}
          </p>

          <p>
            <b>Phone:</b>
            ${escapeHTML(phone)}
          </p>

          <p>
            ⭐ ${escapeHTML(rating)}
          </p>


          ${
            loggedInUser?.role === "student"

            ?

            `

              <label>
                <b>Select Date:</b>
              </label>

              <input
                type="date"
                id="date-${serviceId}"
                min="${new Date().toISOString().split("T")[0]}"
              >

              <label>
                <b>Select Time:</b>
              </label>

              <input
                type="time"
                id="time-${serviceId}"
              >

              <button
                onclick="bookService(${serviceId})"
              >
                Apply / Book Service
              </button>

            `

            :

            ""
          }


          ${
            isOwner

            ?

            `

              <button
                onclick="deleteService(${serviceId})"
              >
                Delete Service
              </button>

            `

            :

            ""
          }

        </div>

      `;

    });


  } catch (error) {

    console.error(error);

    providerList.innerHTML =
      `<p>${escapeHTML(error.message)}</p>`;

  }

}


// ============================================================
// BOOK SERVICE
// ============================================================

async function bookService(serviceId) {

  const loggedInUser =
    await getCurrentUser();


  if (
    !loggedInUser ||
    loggedInUser.role !== "student"
  ) {

    showMessage(
      "Only students can book services",
      "error"
    );

    return;
  }


  const bookingDate =
    document.getElementById(
      `date-${serviceId}`
    )?.value;


  const bookingTime =
    document.getElementById(
      `time-${serviceId}`
    )?.value;


  if (!bookingDate || !bookingTime) {

    showMessage(
      "Please select booking date and time",
      "error"
    );

    return;
  }


  try {

    const result =
      await apiRequest("/bookings", {

        method: "POST",

        body: JSON.stringify({

          serviceId: serviceId,
          bookingDate: bookingDate,
          bookingTime: bookingTime

        })

      });


    showMessage(
      result.message ||
      "Service booking submitted successfully"
    );


    await displayStudentBookings();

    await updateBookingCount();


  } catch (error) {

    showMessage(
      error.message,
      "error"
    );

  }

}


// ============================================================
// STUDENT BOOKING HISTORY
// ============================================================

async function displayStudentBookings() {

  const studentBookings =
    document.getElementById("studentBookings");

  if (!studentBookings) {
    return;
  }


  studentBookings.innerHTML =
    "<p>Loading bookings...</p>";


  try {

    const bookings =
      await apiRequest("/bookings/mine");


    studentBookings.innerHTML = "";


    if (!bookings || bookings.length === 0) {

      studentBookings.innerHTML =
        "<p>You have not booked any service yet.</p>";

      return;
    }


    bookings.forEach(booking => {

      const status =
        booking.status || "Pending";


      studentBookings.innerHTML += `

        <div class="box">

          <h3>
            ${escapeHTML(booking.service_title)}
          </h3>

          <p>
            <b>Provider:</b>
            ${escapeHTML(booking.provider_name)}
          </p>

          <p>
            <b>Date:</b>
            ${escapeHTML(booking.booking_date)}
          </p>

          <p>
            <b>Time:</b>
            ${escapeHTML(booking.booking_time)}
          </p>

          <p>
            <b>Status:</b>

            <span class="status ${escapeHTML(
              status.toLowerCase()
            )}">

              ${escapeHTML(status)}

            </span>

          </p>


          ${
            status === "Accepted"

            ?

            `

              <button
                onclick="deleteBooking(${booking.id})"
              >
                Delete Booking
              </button>

            `

            :

            `

              <button
                onclick="deleteBooking(${booking.id})"
              >
                Delete Booking
              </button>

            `
          }

        </div>

      `;

    });


  } catch (error) {

    studentBookings.innerHTML =
      `<p>${escapeHTML(error.message)}</p>`;

  }

}


// ============================================================
// PROVIDER BOOKING REQUESTS
// ============================================================

async function displayProviderBookings() {

  const providerBookings =
    document.getElementById("providerBookings");

  if (!providerBookings) {
    return;
  }


  providerBookings.innerHTML =
    "<p>Loading booking requests...</p>";


  try {

    const bookings =
      await apiRequest("/bookings/requests");


    providerBookings.innerHTML = "";


    if (!bookings || bookings.length === 0) {

      providerBookings.innerHTML =
        "<p>No pending booking request.</p>";

      return;
    }


    bookings.forEach(booking => {

      providerBookings.innerHTML += `

        <div class="box">

          <h3>
            ${escapeHTML(booking.service_title)}
          </h3>

          <p>
            <b>Student:</b>
            ${escapeHTML(booking.student_name)}
          </p>

          <p>
            <b>Email:</b>
            ${escapeHTML(booking.student_email)}
          </p>

          <p>
            <b>Phone:</b>
            ${escapeHTML(booking.student_phone || "No phone number")}
          </p>

          <p>
            <b>Date:</b>
            ${escapeHTML(booking.booking_date)}
          </p>

          <p>
            <b>Time:</b>
            ${escapeHTML(booking.booking_time)}
          </p>

          <p>
            <b>Status:</b>

            <span class="status pending">
              ${escapeHTML(booking.status)}
            </span>

          </p>


          <button
            onclick="updateBookingStatus(${booking.id}, 'Accepted')"
          >
            Accept
          </button>


          <button
            onclick="updateBookingStatus(${booking.id}, 'Rejected')"
          >
            Reject
          </button>

        </div>

      `;

    });


  } catch (error) {

    providerBookings.innerHTML =
      `<p>${escapeHTML(error.message)}</p>`;

  }

}


// ============================================================
// PROVIDER BOOKING HISTORY
// ============================================================

async function displayProviderHistory() {

  const providerHistory =
    document.getElementById("providerHistory");

  if (!providerHistory) {
    return;
  }


  providerHistory.innerHTML =
    "<p>Loading booking history...</p>";


  try {

    const bookings =
      await apiRequest("/bookings/history");


    providerHistory.innerHTML = "";


    if (!bookings || bookings.length === 0) {

      providerHistory.innerHTML =
        "<p>No booking history yet.</p>";

      return;
    }


    bookings.forEach(booking => {

      providerHistory.innerHTML += `

        <div class="box">

          <h3>
            ${escapeHTML(booking.service_title)}
          </h3>

          <p>
            <b>Student:</b>
            ${escapeHTML(booking.student_name)}
          </p>

          <p>
            <b>Email:</b>
            ${escapeHTML(booking.student_email)}
          </p>

          <p>
            <b>Phone:</b>
            ${escapeHTML(
              booking.student_phone ||
              "No phone number"
            )}
          </p>

          <p>
            <b>Date:</b>
            ${escapeHTML(booking.booking_date)}
          </p>

          <p>
            <b>Time:</b>
            ${escapeHTML(booking.booking_time)}
          </p>

          <p>
            <b>Status:</b>

            <span class="status ${escapeHTML(
              booking.status.toLowerCase()
            )}">

              ${escapeHTML(booking.status)}

            </span>

          </p>

        </div>

      `;

    });


  } catch (error) {

    providerHistory.innerHTML =
      `<p>${escapeHTML(error.message)}</p>`;

  }

}


// ============================================================
// ACCEPT / REJECT BOOKING
// ============================================================

async function updateBookingStatus(
  bookingId,
  newStatus
) {

  try {

    const result =
      await apiRequest(
        `/bookings/${bookingId}/status`,
        {

          method: "PATCH",

          body: JSON.stringify({

            status: newStatus

          })

        }
      );


    showMessage(
      result.message ||
      `Booking ${newStatus}`
    );


    await displayProviderBookings();

    await displayProviderHistory();

    await updateBookingCount();


  } catch (error) {

    showMessage(
      error.message,
      "error"
    );

  }

}


// ============================================================
// DELETE BOOKING
// ============================================================

async function deleteBooking(bookingId) {

  if (
    !confirm(
      "Are you sure you want to delete this booking?"
    )
  ) {
    return;
  }


  try {

    const result =
      await apiRequest(
        `/bookings/${bookingId}`,
        {
          method: "DELETE"
        }
      );


    showMessage(
      result.message ||
      "Booking deleted successfully"
    );


    await displayStudentBookings();

    await displayProviderBookings();

    await displayProviderHistory();

    await updateBookingCount();


  } catch (error) {

    showMessage(
      error.message,
      "error"
    );

  }

}


// ============================================================
// DELETE SERVICE
// ============================================================

async function deleteService(serviceId) {

  if (
    !confirm(
      "Are you sure you want to delete this service?"
    )
  ) {
    return;
  }


  try {

    const result =
      await apiRequest(
        `/services/${serviceId}`,
        {
          method: "DELETE"
        }
      );


    showMessage(
      result.message ||
      "Service deleted successfully"
    );


    await displayProviderServices();

    await updateBookingCount();


  } catch (error) {

    showMessage(
      error.message,
      "error"
    );

  }

}


// ============================================================
// BOOKING COUNT
// ============================================================

async function updateBookingCount() {

  const bookingCount =
    document.getElementById("bookingCount");

  if (!bookingCount) {
    return;
  }


  try {

    const result =
      await apiRequest("/bookings/count");


    bookingCount.textContent =
      result.count ?? 0;


  } catch (error) {

    console.error(
      "Booking count error:",
      error
    );

    bookingCount.textContent = "0";

  }

}


// ============================================================
// LOGOUT
// ============================================================

async function logout() {

  try {

    await apiRequest(
      "/logout",
      {
        method: "POST"
      }
    );

  } catch (error) {

    console.error(
      "Logout request failed:",
      error
    );

  } finally {

    // Remove JWT

    removeToken();

    // Go back to login

    window.location.href = "login.html";

  }

}
