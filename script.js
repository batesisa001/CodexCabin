const RATE = 425;
const CLEANING_FEE = 145;
const TAX_RATE = 0.1025;

const checkin = document.querySelector("#checkin");
const checkout = document.querySelector("#checkout");
const bookingForm = document.querySelector("#bookingForm");
const formMessage = document.querySelector("#formMessage");
const checkoutModal = document.querySelector("#checkoutModal");
const paymentForm = document.querySelector("#paymentForm");
const checkoutEmail = document.querySelector("#checkoutEmail");
const checkoutError = document.querySelector("#checkoutError");
const stripeCheckoutButton = document.querySelector("#stripeCheckoutButton");
const calendarModal = document.querySelector("#calendarModal");
const calendarMonths = document.querySelector("#calendarMonths");
const calendarTitle = document.querySelector("#calendarTitle");
const calendarSelection = document.querySelector("#calendarSelection");
const checkinDisplay = document.querySelector("#checkinDisplay");
const checkoutDisplay = document.querySelector("#checkoutDisplay");
const calendarPrice = document.querySelector("#calendarPrice");
const applyDates = document.querySelector("#applyDates");

const galleryImages = [
  {
    src: "assets/real-great-room.jpg",
    alt: "The cabin's two-story log great room with leather seating",
    caption: "The great room",
  },
  {
    src: "assets/real-primary-bedroom.jpg",
    alt: "The cabin's spacious primary bedroom with vaulted log ceiling",
    caption: "The primary bedroom",
  },
  {
    src: "assets/real-hot-tub.jpg",
    alt: "Private hot tub on the covered lower deck",
    caption: "The private hot tub",
  },
  {
    src: "assets/real-cabin-exterior.jpg",
    alt: "The real Pine and Peak log cabin on a green Colorado hillside",
    caption: "Your hillside hideaway",
  },
  {
    src: "assets/real-deck-view.jpg",
    alt: "Upper deck with outdoor dining and sweeping mountain views",
    caption: "Dinner with a view",
  },
  {
    src: "assets/real-kitchen.jpg",
    alt: "Spacious wood kitchen with island seating",
    caption: "The main kitchen",
  },
  {
    src: "assets/real-bunk-room.jpg",
    alt: "Log bunk room with two sets of bunk beds",
    caption: "The bunk room",
  },
  {
    src: "assets/real-game-room.jpg",
    alt: "Lower-level game room with foosball, fireplace, and card table",
    caption: "The game room",
  },
  {
    src: "assets/real-primary-bath.jpg",
    alt: "Wood-lined primary bathroom with soaking tub and shower",
    caption: "The primary bath",
  },
  {
    src: "assets/real-mountain-view.jpg",
    alt: "Wide mountain and valley view from the cabin deck",
    caption: "The view from the deck",
  },
];

const today = new Date();
today.setHours(0, 0, 0, 0);
const todayString = toDateInputValue(today);
let calendarCursor = new Date(today.getFullYear(), today.getMonth(), 1);
let selectingCheckout = false;
let previewCheckout = "";

const unavailableDates = new Set([
  ...dateRange(addDays(today, 5), addDays(today, 8)),
  ...dateRange(addDays(today, 27), addDays(today, 30)),
  ...dateRange(addDays(today, 43), addDays(today, 47)),
]);

function toDateInputValue(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().split("T")[0];
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return toDateInputValue(result);
}

function dateRange(startValue, endValue) {
  const dates = [];
  let cursor = parseLocalDate(startValue);
  const end = parseLocalDate(endValue);
  while (cursor <= end) {
    dates.push(toDateInputValue(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function parseLocalDate(value) {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDisplayDate(value) {
  if (!value) return "Choose date";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parseLocalDate(value));
}

function updateDateDisplays() {
  checkinDisplay.textContent = formatDisplayDate(checkin.value);
  checkoutDisplay.textContent = formatDisplayDate(checkout.value);
}

function stayIncludesUnavailable(startValue, endValue) {
  if (!startValue || !endValue) return false;
  const lastNight = addDays(parseLocalDate(endValue), -1);
  return dateRange(startValue, lastNight).some((date) => unavailableDates.has(date));
}

function openCalendar(mode) {
  selectingCheckout = mode === "checkout" && Boolean(checkin.value);
  previewCheckout = "";
  const focusDate = parseLocalDate(selectingCheckout ? checkout.value : checkin.value) || today;
  calendarCursor = new Date(focusDate.getFullYear(), focusDate.getMonth(), 1);
  renderCalendar();
  calendarModal.showModal();
}

function renderCalendar() {
  calendarTitle.textContent = selectingCheckout ? "Select check-out" : "Select check-in";
  calendarMonths.innerHTML = "";
  for (let offset = 0; offset < 2; offset += 1) {
    const month = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + offset, 1);
    calendarMonths.appendChild(buildMonth(month));
  }

  if (checkin.value && checkout.value) {
    calendarSelection.textContent = `${formatDisplayDate(checkin.value)} – ${formatDisplayDate(checkout.value)}`;
    calendarPrice.textContent = `${getNights()} nights · ${formatMoney(updatePrice())} total`;
  } else if (checkin.value) {
    calendarSelection.textContent = `${formatDisplayDate(checkin.value)} – choose departure`;
    calendarPrice.textContent = "Select a check-out date · two-night minimum";
  } else {
    calendarSelection.textContent = "Choose your arrival date";
    calendarPrice.textContent = "Two-night minimum";
  }
  applyDates.disabled = !checkin.value || !checkout.value;
  updateQuickStayButtons();

  document.querySelector("#previousMonth").disabled =
    calendarCursor.getFullYear() === today.getFullYear() &&
    calendarCursor.getMonth() === today.getMonth();
}

function buildMonth(month) {
  const wrapper = document.createElement("section");
  wrapper.className = "calendar-month";
  const heading = document.createElement("h4");
  heading.textContent = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(month);
  wrapper.appendChild(heading);

  const weekdays = document.createElement("div");
  weekdays.className = "calendar-weekdays";
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((day) => {
    const label = document.createElement("span");
    label.textContent = day;
    weekdays.appendChild(label);
  });
  wrapper.appendChild(weekdays);

  const grid = document.createElement("div");
  grid.className = "calendar-days";
  const firstWeekday = month.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();

  for (let index = 0; index < firstWeekday; index += 1) {
    const spacer = document.createElement("span");
    spacer.className = "calendar-day outside";
    grid.appendChild(spacer);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    const value = toDateInputValue(date);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day";
    button.textContent = day;
    button.dataset.date = value;
    button.setAttribute("aria-label", formatDisplayDate(value));

    const isPast = date < today;
    const tooSoon = selectingCheckout && checkin.value &&
      date < parseLocalDate(addDays(parseLocalDate(checkin.value), 2));
    const crossesBooking = selectingCheckout && checkin.value &&
      date > parseLocalDate(checkin.value) && stayIncludesUnavailable(checkin.value, value);
    const isCheckoutOnly = selectingCheckout && unavailableDates.has(value) &&
      !tooSoon && !crossesBooking;
    button.disabled = isPast || (!selectingCheckout && unavailableDates.has(value)) ||
      tooSoon || crossesBooking;
    if (isCheckoutOnly) {
      button.classList.add("checkout-only");
      button.setAttribute("aria-label", `${formatDisplayDate(value)}, checkout only`);
    }

    if (value === checkin.value) button.classList.add("range-start");
    if (value === checkout.value) button.classList.add("range-end");
    if (value === todayString) button.classList.add("today");
    if (checkin.value && checkout.value && date > parseLocalDate(checkin.value) && date < parseLocalDate(checkout.value)) {
      button.classList.add("in-range");
    }
    if (selectingCheckout && checkin.value && previewCheckout && !checkout.value) {
      const previewEnd = parseLocalDate(previewCheckout);
      if (date > parseLocalDate(checkin.value) && date < previewEnd) button.classList.add("preview-range");
      if (value === previewCheckout) button.classList.add("preview-end");
    }
    button.addEventListener("click", () => selectCalendarDate(value));
    button.addEventListener("mouseenter", () => previewRange(value, button.disabled));
    button.addEventListener("focus", () => previewRange(value, button.disabled));
    grid.appendChild(button);
  }

  wrapper.appendChild(grid);
  return wrapper;
}

function selectCalendarDate(value) {
  if (!selectingCheckout) {
    checkin.value = value;
    checkout.value = "";
    selectingCheckout = true;
    previewCheckout = "";
    formMessage.textContent = "";
    updateDateDisplays();
    updatePrice();
    renderCalendar();
    return;
  }

  checkout.value = value;
  previewCheckout = "";
  formMessage.textContent = "";
  updateDateDisplays();
  updatePrice();
  renderCalendar();
}

function previewRange(value, disabled) {
  if (!selectingCheckout || !checkin.value || checkout.value || disabled) return;
  previewCheckout = value;
  const start = parseLocalDate(checkin.value);
  const end = parseLocalDate(value);
  calendarMonths.querySelectorAll(".calendar-day[data-date]").forEach((button) => {
    const buttonDate = parseLocalDate(button.dataset.date);
    button.classList.toggle("preview-range", buttonDate > start && buttonDate < end);
    button.classList.toggle("preview-end", button.dataset.date === value);
  });
  calendarSelection.textContent = `${formatDisplayDate(checkin.value)} – ${formatDisplayDate(value)}`;
  const previewNights = Math.round((end - start) / 86400000);
  const previewStay = previewNights * RATE;
  const previewTaxes = Math.round((previewStay + CLEANING_FEE) * TAX_RATE);
  calendarPrice.textContent = `${previewNights} nights · ${formatMoney(previewStay + CLEANING_FEE + previewTaxes)} total`;
}

function chooseQuickStay(nights) {
  if (!checkin.value) return;
  const proposedCheckout = addDays(parseLocalDate(checkin.value), nights);
  if (stayIncludesUnavailable(checkin.value, proposedCheckout)) {
    calendarPrice.textContent = `${nights}-night stay crosses booked dates`;
    return;
  }
  checkout.value = proposedCheckout;
  selectingCheckout = true;
  previewCheckout = "";
  updateDateDisplays();
  updatePrice();
  renderCalendar();
}

function updateQuickStayButtons() {
  document.querySelectorAll("#quickStays button").forEach((button) => {
    const nights = Number(button.dataset.nights);
    const proposedCheckout = checkin.value ? addDays(parseLocalDate(checkin.value), nights) : "";
    button.disabled = !checkin.value || stayIncludesUnavailable(checkin.value, proposedCheckout);
    button.classList.toggle("active", Boolean(checkout.value) && getNights() === nights);
  });
}

function getNights() {
  const start = parseLocalDate(checkin.value);
  const end = parseLocalDate(checkout.value);
  if (!start || !end) return 0;
  return Math.round((end - start) / 86400000);
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function updatePrice() {
  const nights = Math.max(0, getNights());
  const stay = nights * RATE;
  const taxes = Math.round((stay + CLEANING_FEE) * TAX_RATE);
  const total = stay + CLEANING_FEE + taxes;
  document.querySelector("#nightCount").textContent = nights;
  document.querySelector("#stayTotal").textContent = formatMoney(stay);
  document.querySelector("#taxTotal").textContent = formatMoney(taxes);
  document.querySelector("#grandTotal").textContent = formatMoney(total);
  document.querySelector("#paymentTotal").textContent = formatMoney(total);
  return total;
}

document.querySelector("#checkinButton").addEventListener("click", () => openCalendar("checkin"));
document.querySelector("#checkoutButton").addEventListener("click", () => openCalendar("checkout"));
document.querySelector("#previousMonth").addEventListener("click", () => {
  calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
  renderCalendar();
});
document.querySelector("#nextMonth").addEventListener("click", () => {
  calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
  renderCalendar();
});
document.querySelector("#clearDates").addEventListener("click", () => {
  checkin.value = "";
  checkout.value = "";
  selectingCheckout = false;
  previewCheckout = "";
  updateDateDisplays();
  updatePrice();
  renderCalendar();
});
document.querySelectorAll("#quickStays button").forEach((button) => {
  button.addEventListener("click", () => chooseQuickStay(Number(button.dataset.nights)));
});
applyDates.addEventListener("click", () => {
  if (!checkin.value || !checkout.value) return;
  calendarModal.close();
  document.querySelector("#checkoutButton").focus();
});

bookingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const nights = getNights();
  if (nights < 2) {
    formMessage.textContent = "Please choose a stay of at least two nights.";
    return;
  }

  const start = parseLocalDate(checkin.value);
  const end = parseLocalDate(checkout.value);
  const guests = document.querySelector("#guests").value;
  const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
  document.querySelector("#checkoutSummary").textContent =
    `${dateFormat.format(start)}–${dateFormat.format(end)} · ${guests} guest${guests === "1" ? "" : "s"} · ${formatMoney(updatePrice())}`;
  checkoutModal.showModal();
});

paymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  checkoutError.textContent = "";
  stripeCheckoutButton.disabled = true;
  stripeCheckoutButton.setAttribute("aria-busy", "true");
  const originalLabel = stripeCheckoutButton.innerHTML;
  stripeCheckoutButton.textContent = "Opening secure checkout…";

  try {
    const response = await fetch("/api/create-checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        checkin: checkin.value,
        checkout: checkout.value,
        guests: Number(document.querySelector("#guests").value),
        email: checkoutEmail.value,
      }),
    });
    const isJson = response.headers.get("content-type")?.includes("application/json");
    const data = isJson ? await response.json() : {};
    if (!response.ok) throw new Error(data.error || "Unable to start checkout.");
    if (!data.url) throw new Error("Stripe did not return a checkout URL.");
    window.location.assign(data.url);
  } catch (error) {
    checkoutError.textContent = window.location.protocol === "file:"
      ? "Stripe checkout requires the local server. Run npm install, then npm start."
      : error.message;
    stripeCheckoutButton.disabled = false;
    stripeCheckoutButton.removeAttribute("aria-busy");
    stripeCheckoutButton.innerHTML = originalLabel;
  }
});

document.querySelectorAll(".modal-close").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});

document.querySelector("#doneButton").addEventListener("click", () => checkoutModal.close());

async function handleCheckoutReturn() {
  const query = new URLSearchParams(window.location.search);
  const sessionId = query.get("session_id");
  if (query.get("checkout") === "cancelled") {
    formMessage.textContent = "Payment was cancelled. Your dates have not been booked.";
    history.replaceState({}, "", `${window.location.pathname}#book`);
    return;
  }
  if (query.get("checkout") !== "success" || !sessionId) return;

  try {
    const response = await fetch(`/api/checkout-session/${encodeURIComponent(sessionId)}`);
    const session = await response.json();
    if (!response.ok) throw new Error(session.error || "Unable to confirm payment.");
    document.querySelector(".checkout-heading").hidden = true;
    paymentForm.hidden = true;
    document.querySelector("#successState").hidden = false;
    const isPaid = session.paymentStatus === "paid";
    document.querySelector("#successTitle").textContent =
      isPaid ? "Your stay is confirmed." : "Your payment is processing.";
    document.querySelector("#successMessage").textContent = isPaid
      ? `A receipt and booking confirmation were sent to ${session.email}.`
      : `Stripe is processing the bank payment for ${session.checkin}–${session.checkout}. We’ll confirm the stay when it clears.`;
    checkoutModal.showModal();
    history.replaceState({}, "", `${window.location.pathname}#book`);
  } catch (error) {
    formMessage.textContent = error.message;
  }
}

document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right &&
      event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) dialog.close();
  });
});

let galleryIndex = 0;
const galleryModal = document.querySelector("#galleryModal");
const modalImage = document.querySelector("#modalImage");
const modalCaption = document.querySelector("#modalCaption");

function openGallery(index) {
  galleryIndex = index;
  const image = galleryImages[galleryIndex];
  modalImage.src = image.src;
  modalImage.alt = image.alt;
  modalCaption.textContent = image.caption;
  if (!galleryModal.open) galleryModal.showModal();
}

function moveGallery(direction) {
  galleryIndex = (galleryIndex + direction + galleryImages.length) % galleryImages.length;
  openGallery(galleryIndex);
}

document.querySelectorAll(".gallery-card").forEach((card) => {
  card.addEventListener("click", () => openGallery(Number(card.dataset.image)));
});
document.querySelector("#viewGallery").addEventListener("click", () => openGallery(0));
document.querySelector(".gallery-arrow.previous").addEventListener("click", () => moveGallery(-1));
document.querySelector(".gallery-arrow.next").addEventListener("click", () => moveGallery(1));

document.addEventListener("keydown", (event) => {
  if (!galleryModal.open) return;
  if (event.key === "ArrowLeft") moveGallery(-1);
  if (event.key === "ArrowRight") moveGallery(1);
});

const defaultCheckin = new Date();
defaultCheckin.setDate(defaultCheckin.getDate() + 14);
checkin.value = toDateInputValue(defaultCheckin);
checkout.value = addDays(defaultCheckin, 3);
updateDateDisplays();
updatePrice();
handleCheckoutReturn();
