import "./style.css";

const app = document.querySelector("#app");
const tokenKey = "zahid-admin-token";
const wishlistKey = "zahid-wishlist";
document.documentElement.dataset.theme = "light";
const appPath = typeof history.state?.appPath === "string" ? history.state.appPath : location.pathname;
if (location.pathname !== "/" || history.state?.appPath) {
  history.replaceState({ appPath }, "", `/${location.hash}`);
}
const phoneCountryOptions = [
  ["IN", "+91", "India"],
  ["US", "+1", "United States"],
  ["CA", "+1", "Canada"],
  ["GB", "+44", "United Kingdom"],
  ["AU", "+61", "Australia"],
  ["NZ", "+64", "New Zealand"],
  ["AE", "+971", "United Arab Emirates"],
  ["SA", "+966", "Saudi Arabia"],
  ["QA", "+974", "Qatar"],
  ["KW", "+965", "Kuwait"],
  ["OM", "+968", "Oman"],
  ["BH", "+973", "Bahrain"],
  ["SG", "+65", "Singapore"],
  ["MY", "+60", "Malaysia"],
  ["LK", "+94", "Sri Lanka"],
  ["BD", "+880", "Bangladesh"],
  ["PK", "+92", "Pakistan"],
  ["NP", "+977", "Nepal"],
  ["ZA", "+27", "South Africa"],
  ["DE", "+49", "Germany"],
  ["FR", "+33", "France"],
].map(([country, code, name]) =>
  `<option value="${code}" ${country === "IN" ? "selected" : ""}>${name} (${code})</option>`,
).join("");
const money = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const callNumber = (value = "") => {
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return "";
  if (String(value).trim().startsWith("+")) return `tel:+${digits}`;
  return digits.startsWith("91") ? `tel:+${digits}` : `tel:+91${digits}`;
};
const imageUrl = (image) => image?.startsWith("http") ? image : image ? `${window.location.origin}${image}` : "";
const productImages = (product) => {
  const images = Array.isArray(product.productImages) ? product.productImages.filter(Boolean) : [];
  return images.length ? images : product.productImage ? [product.productImage] : [];
};

let products = [];
let adminOrders = [];
let checkoutAccessToken = "";
let pendingRazorpayPayment = null;
let searchTerm = "";
let selectedMaterial = "All materials";
let selectedCategory = "All categories";

async function api(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const adminToken = localStorage.getItem(tokenKey);
  if (!headers.has("Authorization") && adminToken) headers.set("Authorization", `Bearer ${adminToken}`);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && adminToken && headers.get("Authorization") === `Bearer ${adminToken}`) {
      localStorage.removeItem(tokenKey);
      if (appPath.startsWith("/admin")) location.assign("/admin");
    }
    throw new Error(data.message || "Unable to complete your request.");
  }
  return data;
}

function wishlistItems() {
  try {
    const items = JSON.parse(localStorage.getItem(wishlistKey) || "[]");
    return Array.isArray(items) ? [...new Set(items.filter((id) => typeof id === "string"))] : [];
  } catch {
    return [];
  }
}

function setWishlist(items) {
  const saved = [...new Set(items)];
  localStorage.setItem(wishlistKey, JSON.stringify(saved));
  refreshWishlistButtons();
}

function wishlistButton(product, extraClass = "") {
  const saved = wishlistItems().includes(product._id);
  return `<button class="wishlist-toggle ${extraClass}" type="button" data-wishlist-toggle="${escapeHtml(product._id)}" data-wishlist-name="${escapeHtml(product.productName)}" aria-pressed="${saved}" aria-label="${saved ? "Remove" : "Add"} ${escapeHtml(product.productName)} ${saved ? "from" : "to"} wishlist"><span aria-hidden="true">${saved ? "♥" : "♡"}</span></button>`;
}

function refreshWishlistButtons() {
  const saved = new Set(wishlistItems());
  document.querySelectorAll("[data-wishlist-toggle]").forEach((button) => {
    const isSaved = saved.has(button.dataset.wishlistToggle);
    const name = button.dataset.wishlistName;
    button.setAttribute("aria-pressed", String(isSaved));
    button.setAttribute("aria-label", `${isSaved ? "Remove" : "Add"} ${name} ${isSaved ? "from" : "to"} wishlist`);
    button.innerHTML = `<span aria-hidden="true">${isSaved ? "♥" : "♡"}</span>`;
  });
}

function toggleWishlist(productId) {
  const items = wishlistItems();
  const isSaved = items.includes(productId);
  setWishlist(isSaved ? items.filter((id) => id !== productId) : [...items, productId]);
  const product = products.find((item) => item._id === productId);
  notify(isSaved ? `${product?.productName || "Piece"} removed from your wishlist.` : `${product?.productName || "Piece"} saved to your wishlist.`);
}

function header(homePage = true) {
  const collectionLink = homePage ? "#collection" : "/#collection";
  const storyLink = homePage ? "#story" : "/#story";
  const contactLink = homePage ? "#contact" : "/#contact";
  return `<div class="announcement">Thoughtful design, made to last <span>✦</span> Free delivery within 1.5 km</div>
    <header class="site-header"><a class="brand" href="/" aria-label="Zahid Furnitures home"><span class="brand-mark">Z</span><span>ZAHID <small>FURNITURES</small></span></a>
      <button class="menu-toggle" aria-label="Open menu" aria-expanded="false">☰</button>
      <nav class="main-nav"><a class="active" href="/">Home</a><a href="${collectionLink}">Products</a><a href="${storyLink}">About us</a><a href="${contactLink}">Contact</a></nav>
      <div class="header-actions"><button class="icon-button" data-open-search aria-label="Search products"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button><button class="wishlist-button" data-open-wishlist aria-label="Open wishlist">♡ Wishlist</button></div>
    </header>`;
}

function productCard(product, index) {
  const image = imageUrl(product.productImage);
  return `<article class="product-card" style="--card-delay:${index * 70}ms">
    <div class="product-visual"><button class="product-image" data-product="${escapeHtml(product._id)}" aria-label="View ${escapeHtml(product.productName)}">
      <img src="${escapeHtml(image)}" alt="${escapeHtml(product.productName)}" loading="lazy" />
      ${product.quantity === 0 ? '<span class="sold-out">Sold out</span>' : ""}
    </button>${wishlistButton(product)}</div>
    <div class="product-title-row"><button class="product-name" data-product="${escapeHtml(product._id)}">${escapeHtml(product.productName)}</button><strong>${money(product.price)}</strong></div>
    <div class="product-meta"><span>${escapeHtml(product.materialType)}</span><span>${product.quantity > 0 ? `${product.quantity} in stock` : "Currently unavailable"}</span></div>
    <p class="product-description">${escapeHtml(product.description)}</p>
    <button class="text-link" data-product="${escapeHtml(product._id)}">View product <span>↗</span></button>
  </article>`;
}

function homePage() {
  app.innerHTML = `${header()}<main>
    <section class="hero"><div class="hero-photo"></div><div class="hero-content"><p class="eyebrow"><span></span> THE ART OF SLOW LIVING</p><h1>A home,<br /><em>well made.</em></h1><p class="hero-copy">Furniture that feels like it has always belonged. Thoughtfully made for the moments that make a house a home.</p><a class="button button-dark collection-cta" href="#collection">Explore the collection <span>↗</span></a><div class="hero-note"><span class="hero-note-line"></span> Designed with intention. Made to be lived in.</div></div><div class="hero-index">01 <span>/</span> 04</div></section>
    <section class="intro-strip" id="story"><p>DESIGNED TO STAY</p><h2>Considered pieces for<br />the life you live.</h2><p class="intro-desc">Honest materials. Quiet details. A little more room for what matters.</p><a href="#contact" class="underlined">Our point of view <span>↗</span></a></section>
    <section class="collection section-wrap" id="collection"><div class="section-heading"><div><p class="eyebrow">THE COLLECTION</p><h2>Made for <em>living.</em></h2></div><div class="collection-controls"><label class="search-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input id="product-search" name="productSearch" type="search" placeholder="Search pieces..." aria-label="Search products" data-search /></label><select id="category-filter" name="categoryFilter" aria-label="Filter by category" data-category><option>All categories</option><option>Furniture</option><option>Home Appliances</option></select><select id="material-filter" name="materialFilter" aria-label="Filter by material" data-material><option>All materials</option></select></div></div>
      <div class="collection-count"><span data-result-count>Curated for your home</span><span>01 — 06</span></div><div class="product-grid" data-products><div class="loading-state">Finding pieces for your home...</div></div><div class="empty-state" hidden><span>✳</span><h3>No pieces found</h3><p>Try a different search or filter.</p><button class="text-link" data-clear-filters>Clear filters <span>↗</span></button></div></section>
    <section class="craft-banner"><div class="craft-image"></div><div class="craft-copy"><p class="eyebrow">A THOUGHTFUL DIFFERENCE</p><h2>Good furniture<br />feels <em>like home.</em></h2><p>We believe the best rooms aren’t finished — they’re lived in. Our pieces are made to grow with you, gather your people, and hold the everyday beautifully.</p><a class="button button-outline" href="#contact">Get to know us <span>↗</span></a></div></section>
    <section class="newsletter" id="contact"><p class="eyebrow">HERE WHEN YOU NEED US</p><h2>Come make yourself at <em>home.</em></h2><p>Have a question about a piece? Explore our collection and find something made for your space.</p><div class="contact-numbers" aria-label="Store contact numbers"><a href="${callNumber("9042159644")}" aria-label="Call 9042159644">9042159644</a><a href="${callNumber("8428842746")}" aria-label="Call 8428842746">8428842746</a></div><a class="button button-dark collection-cta" href="#collection">Explore the collection <span>↗</span></a></section>
    </main>${footer()}<div id="overlay-root"></div>`;
  bindHeader(true);
  bindStorefront();
  loadProducts();
}

function footer(homePage = true) {
  const collectionLink = homePage ? "#collection" : "/#collection";
  const storyLink = homePage ? "#story" : "/#story";
  const contactLink = homePage ? "#contact" : "/#contact";
  const adminLink = localStorage.getItem(tokenKey)
    ? '<a class="admin-link" href="/admin">Admin access</a>'
    : "";
  return `<footer class="footer"><div class="footer-main"><div class="footer-brand-group"><a class="brand brand-light" href="/"><span class="brand-mark">Z</span><span>ZAHID <small>FURNITURES</small></span></a><div class="footer-contact"><a href="${callNumber("9042159644")}" aria-label="Call 9042159644">9042159644</a><a href="${callNumber("8428842746")}" aria-label="Call 8428842746">8428842746</a></div></div><p>Thoughtful furniture<br />for the life you live.</p><div class="footer-links"><a href="${collectionLink}">Collection</a><a href="${storyLink}">Our story</a><a href="${contactLink}">Get in touch</a></div>${adminLink}</div><div class="footer-bottom"><span>© ${new Date().getFullYear()} Zahid Furnitures</span><span>Made with intention, for home.</span></div></footer>`;
}

async function loadProducts() {
  const grid = document.querySelector("[data-products]");
  try {
    products = await api("/api/products");
    renderProducts();
  } catch (error) {
    grid.innerHTML = `<div class="loading-state error-state">${escapeHtml(error.message)}<br /><small>Start the API and connect MongoDB to load the collection.</small></div>`;
  }
}

function renderProducts() {
  const grid = document.querySelector("[data-products]");
  if (!grid) return;
  const categories = document.querySelector("[data-category]");
  const category = categories.value || selectedCategory;
  categories.value = [...categories.options].some((option) => option.value === category) ? category : "All categories";
  selectedCategory = categories.value;
  const materials = [...new Set(products.map((p) => p.materialType).filter(Boolean))].sort();
  const select = document.querySelector("[data-material]");
  const current = select.value || selectedMaterial;
  select.innerHTML = `<option>All materials</option>${materials.map((material) => `<option>${escapeHtml(material)}</option>`).join("")}`;
  if ([...select.options].some((option) => option.value === current)) select.value = current;
  const filtered = products.filter((p) => {
    const query = searchTerm.toLowerCase();
    const productCategory = p.productCategory || "Furniture";
    const matchesText = `${p.productName} ${productCategory} ${p.materialType} ${p.description}`.toLowerCase().includes(query);
    return matchesText
      && (selectedCategory === "All categories" || productCategory === selectedCategory)
      && (selectedMaterial === "All materials" || p.materialType === selectedMaterial);
  });
  grid.innerHTML = filtered.map(productCard).join("");
  document.querySelector("[data-result-count]").textContent = `${filtered.length} ${filtered.length === 1 ? "piece" : "pieces"} to discover`;
  document.querySelector(".empty-state").hidden = filtered.length !== 0;
  grid.hidden = filtered.length === 0;
}

function bindStorefront() {
  document.querySelector("[data-search]").addEventListener("input", (event) => { searchTerm = event.target.value; renderProducts(); });
  document.querySelector("[data-category]").addEventListener("change", (event) => { selectedCategory = event.target.value; renderProducts(); });
  document.querySelector("[data-material]").addEventListener("change", (event) => { selectedMaterial = event.target.value; renderProducts(); });
  document.querySelector("[data-clear-filters]").addEventListener("click", () => { searchTerm = ""; selectedCategory = "All categories"; selectedMaterial = "All materials"; document.querySelector("[data-search]").value = ""; document.querySelector("[data-category]").value = selectedCategory; document.querySelector("[data-material]").value = selectedMaterial; renderProducts(); });
  document.querySelector("[data-products]").addEventListener("click", (event) => {
    const wishlistButton = event.target.closest("[data-wishlist-toggle]");
    if (wishlistButton) {
      toggleWishlist(wishlistButton.dataset.wishlistToggle);
      return;
    }
    const button = event.target.closest("[data-product]");
    if (button) openProduct(button.dataset.product);
  });
}

function bindHeader(homePage) {
  document.querySelector("[data-open-search]").addEventListener("click", () => {
    if (!homePage) {
      location.assign("/#collection");
      return;
    }
    document.querySelector("#collection").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => document.querySelector("[data-search]").focus(), 350);
  });
  document.querySelector("[data-open-wishlist]").addEventListener("click", openWishlist);
  document.querySelector(".menu-toggle").addEventListener("click", (event) => {
    const nav = document.querySelector(".main-nav");
    const open = nav.classList.toggle("nav-open");
    event.currentTarget.setAttribute("aria-expanded", String(open));
  });
}

function showOverlay(content, className = "") {
  const root = document.querySelector("#overlay-root");
  root.innerHTML = `<div class="overlay" data-close-overlay><section class="modal ${className}" role="dialog" aria-modal="true">${content}</section></div>`;
  root.querySelector(".overlay").addEventListener("click", (event) => { if (event.target === event.currentTarget) root.innerHTML = ""; });
  root.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => { root.innerHTML = ""; });
  });
  root.querySelector(".modal").focus();
}

function openProduct(id) {
  location.assign(`/product/${encodeURIComponent(id)}`);
}

function productDetailMarkup(product) {
  const gallery = productImages(product);
  const available = product.quantity > 0;
  return `<div class="product-detail"><div class="detail-gallery"><div class="detail-image"><img data-detail-image src="${escapeHtml(imageUrl(gallery[0]))}" alt="${escapeHtml(product.productName)}" />${gallery.length > 1 ? `<button class="gallery-arrow gallery-previous" type="button" data-gallery-step="-1" aria-label="Previous image">‹</button><button class="gallery-arrow gallery-next" type="button" data-gallery-step="1" aria-label="Next image">›</button><span class="gallery-count" data-gallery-count>1 / ${gallery.length}</span>` : ""}</div>${gallery.length > 1 ? `<div class="detail-thumbnails">${gallery.map((image, index) => `<button type="button" data-gallery-index="${index}" aria-label="Show image ${index + 1}" aria-pressed="${index === 0}"><img src="${escapeHtml(imageUrl(image))}" alt="" /></button>`).join("")}</div>` : ""}</div><div class="detail-copy"><p class="eyebrow">${escapeHtml(product.productCategory || "Furniture")} · ${escapeHtml(product.materialType)}</p><h1>${escapeHtml(product.productName)}</h1><strong class="detail-price">${money(product.price)}</strong><p>${escapeHtml(product.description)}</p><p class="stock-note">${available ? `${product.quantity} available to bring home` : "Currently out of stock"}</p><div class="detail-actions"><button class="button button-dark" data-buy="${escapeHtml(product._id)}" ${available ? "" : "disabled"}>Buy now <span>↗</span></button>${wishlistButton(product, "detail-wishlist")}</div><div class="detail-assurance">Thoughtfully made · Secure checkout · Delivery available</div></div></div>`;
}

function bindProductDetail(product) {
  const gallery = productImages(product);
  let activeImage = 0;
  const showGalleryImage = (index) => {
    activeImage = (index + gallery.length) % gallery.length;
    document.querySelector("[data-detail-image]").src = imageUrl(gallery[activeImage]);
    document.querySelectorAll("[data-gallery-index]").forEach((button) => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.galleryIndex) === activeImage));
    });
    const count = document.querySelector("[data-gallery-count]");
    if (count) count.textContent = `${activeImage + 1} / ${gallery.length}`;
  };
  document.querySelectorAll("[data-gallery-step]").forEach((button) => button.addEventListener("click", () => {
    showGalleryImage(activeImage + Number(button.dataset.galleryStep));
  }));
  document.querySelectorAll("[data-gallery-index]").forEach((button) => button.addEventListener("click", () => {
    showGalleryImage(Number(button.dataset.galleryIndex));
  }));
  document.querySelector("[data-buy]")?.addEventListener("click", () => buyProduct(product, 1));
  document.querySelector("[data-wishlist-toggle]")?.addEventListener("click", (event) => {
    toggleWishlist(event.currentTarget.dataset.wishlistToggle);
  });
}

async function productPage(id) {
  try {
    products = await api("/api/products");
    const product = products.find((item) => item._id === id);
    app.innerHTML = `${header(false)}<main class="product-page"><a class="product-back-link" href="/#collection">← Back to collection</a>${product ? productDetailMarkup(product) : '<div class="product-not-found"><h1>Piece not found</h1><p>This product may have been removed from the collection.</p><a class="button button-dark" href="/#collection">Browse the collection</a></div>'}</main>${footer(false)}<div id="overlay-root"></div>`;
    bindHeader(false);
    if (product) bindProductDetail(product);
  } catch (error) {
    app.innerHTML = `${header(false)}<main class="product-page"><a class="product-back-link" href="/#collection">← Back to collection</a><div class="product-not-found"><h1>Unable to load this piece</h1><p>${escapeHtml(error.message)}</p><a class="button button-dark" href="/#collection">Back to collection</a></div></main>${footer(false)}<div id="overlay-root"></div>`;
    bindHeader(false);
  }
}

function notify(message) {
  const notice = document.createElement("div");
  notice.className = "toast";
  notice.textContent = message;
  document.body.append(notice);
  setTimeout(() => notice.remove(), 2600);
}

function openWishlist() {
  const savedIds = wishlistItems();
  const savedProducts = savedIds.map((id) => products.find((product) => product._id === id)).filter(Boolean);
  if (products.length && savedProducts.length !== savedIds.length) {
    setWishlist(savedProducts.map((product) => product._id));
  }
  const rows = savedProducts.map((product) => {
    const purchaseAction = product.quantity > 0
      ? `<button class="button button-dark" data-wishlist-buy="${escapeHtml(product._id)}">Buy now</button>`
      : '<span class="wishlist-out-of-stock" role="status">Out of stock</span>';
    return `<article class="wishlist-item"><img src="${escapeHtml(imageUrl(product.productImage))}" alt="" /><div class="wishlist-item-info"><strong>${escapeHtml(product.productName)}</strong><small>${money(product.price)}</small></div><div class="wishlist-item-actions">${purchaseAction}<button class="text-link" data-wishlist-remove="${escapeHtml(product._id)}">Remove</button></div></article>`;
  }).join("");
  const collectionLink = appPath === "/" ? "#collection" : "/#collection";
  showOverlay(`<button class="modal-close" data-close aria-label="Close wishlist">×</button><div class="wishlist-modal"><p class="eyebrow">YOUR SAVED PIECES</p><h2>Wishlist <span>(${savedProducts.length})</span></h2>${rows ? `<div class="wishlist-list">${rows}</div>` : `<p class="empty-wishlist">No saved pieces yet. Tap a heart on any piece to add it here.</p><a class="button button-dark" href="${collectionLink}" data-close>Browse products</a>`}</div>`, "wishlist-dialog");
  document.querySelectorAll("[data-wishlist-remove]").forEach((button) => button.addEventListener("click", () => {
    toggleWishlist(button.dataset.wishlistRemove);
    openWishlist();
  }));
  document.querySelectorAll("[data-wishlist-buy]").forEach((button) => button.addEventListener("click", () => {
    const product = products.find((item) => item._id === button.dataset.wishlistBuy);
    if (product) buyProduct(product, 1);
  }));
}

async function checkout(items) {
  if (pendingRazorpayPayment && sameOrderItems(pendingRazorpayPayment.items, items)) {
    showRazorpayStatus(
      pendingRazorpayPayment.order,
      pendingRazorpayPayment.payment,
      pendingRazorpayPayment.items,
      "Your secure checkout is still open for this order."
    );
    return;
  }
  checkoutAccessToken = "";
  showContactStep(items);
}

function showContactStep(items) {
  showOverlay(`<button class="modal-close" data-close aria-label="Close checkout">×</button><form class="checkout-form" data-contact-form><p class="eyebrow">SECURE CHECKOUT · STEP 1 OF 2</p><h2>Delivery details</h2><p class="form-intro">Tell us where to deliver and who to contact. No verification code is required.</p><label>Name<input name="customerName" type="text" maxlength="100" autocomplete="name" required placeholder="Full name" /></label><label>Mobile number<span class="phone-input"><select name="countryCode" aria-label="Select country calling code" autocomplete="tel-country-code" required>${phoneCountryOptions}</select><input name="phone" type="tel" inputmode="numeric" pattern="[0-9]{4,14}" maxlength="14" autocomplete="tel-national" required placeholder="Mobile number" /></span></label><label>Address<textarea name="customerAddress" maxlength="500" autocomplete="street-address" required rows="3" placeholder="House / flat number, street, landmark"></textarea></label><p class="form-error" data-checkout-error role="alert"></p><button class="button button-dark" type="submit">Continue to payment <span>↗</span></button></form>`, "checkout-modal");
  const phoneInput = document.querySelector("[data-contact-form] input[name=phone]");
  phoneInput.addEventListener("input", () => {
    const digits = phoneInput.value.replace(/\D/g, "").slice(0, 14);
    if (phoneInput.value !== digits) phoneInput.value = digits;
  });
  document.querySelector("[data-contact-form]").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const customer = {
      name: data.get("customerName").trim(),
      countryCode: data.get("countryCode"),
      phone: data.get("phone").trim(),
      address: data.get("customerAddress").trim(),
    };
    showPaymentStep(items, customer);
  });
}

function checkoutTotal(items) {
  return items.reduce((sum, item) => sum + (products.find((product) => product._id === item.productId)?.price || 0) * item.quantity, 0);
}

function showPaymentStep(items, customer) {
  const total = checkoutTotal(items);
  showOverlay(`<button class="modal-close" data-close aria-label="Close checkout">×</button><form class="checkout-form" data-payment-form><p class="eyebrow">SECURE CHECKOUT · STEP 2 OF 2</p><h2>Payment</h2><p class="checkout-total">Order total <strong>${money(total)}</strong></p><div class="choice-option"><span><strong>Cash on delivery</strong><small>Pay when your order arrives.</small></span></div><p class="form-error" data-checkout-error role="alert"></p><button class="button button-dark" type="submit">Place order <span>↗</span></button></form>`, "checkout-modal");
  document.querySelector("[data-payment-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button[type=submit]");
    const error = form.querySelector("[data-checkout-error]");
    const paymentMethod = "cod";
    button.disabled = true;
    error.textContent = "";
    try {
      const result = await api("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName: customer.name,
          customerCountryCode: customer.countryCode,
          customerPhone: customer.phone,
          customerAddress: customer.address,
          items: items.map(itemToOrder),
          paymentMethod,
        }),
      });
      await loadProducts();
      showOrderConfirmation(result.order, "Your cash-on-delivery order has been placed.");
    } catch (requestError) {
      error.textContent = requestError.message;
      button.disabled = false;
    }
  });
}

function itemToOrder(item) {
  return { productId: item.productId, quantity: item.quantity };
}

function showOrderConfirmation(order, message) {
  showOverlay(`<button class="modal-close" data-close aria-label="Close order confirmation">×</button><div class="checkout-form"><p class="eyebrow">ORDER PLACED</p><h2>Thank you.</h2><p>${escapeHtml(message)}</p><p class="form-intro">Order reference: ${escapeHtml(order._id)}</p><a class="button button-dark" href="#collection" data-close>Continue shopping</a></div>`, "checkout-modal");
}

function sameOrderItems(first, second) {
  const normalize = (items) => items.map(itemToOrder)
    .sort((left, right) => left.productId.localeCompare(right.productId));
  return JSON.stringify(normalize(first)) === JSON.stringify(normalize(second));
}

function showRazorpayPayment(order, payment, items) {
  if (!payment?.keyId || !payment?.orderId || !payment?.amount) {
    showRazorpayStatus(order, payment, items, "Secure payment could not be initialized.");
    return;
  }
  pendingRazorpayPayment = { order, payment, items };
  startRazorpayCheckout(order, payment, items);
}

function startRazorpayCheckout(order, payment, items) {
  if (typeof window.Razorpay !== "function") {
    showRazorpayStatus(order, payment, items, "Secure checkout did not load. Check your connection and try again.");
    return;
  }
  try {
    const checkout = new window.Razorpay({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      name: "Zahid Furnitures",
      description: `Order ${String(order._id).slice(-8).toUpperCase()}`,
      prefill: {
        name: String(order.customerName || ""),
        contact: String(order.customerPhone || "").replace(/^\+\d{1,3}/, ""),
      },
      theme: { color: "#65704f" },
      handler: (response) => verifyRazorpayPayment(order, payment, items, response),
      modal: { ondismiss: () => checkRazorpayPaymentStatus(order, payment, items) },
    });
    checkout.on("payment.failed", () => notify("Payment wasn't completed. You can retry securely from the checkout window."));
    checkout.open();
  } catch {
    showRazorpayStatus(order, payment, items, "Secure checkout could not be opened. Please try again.");
  }
}

function showRazorpayStatus(order, payment, items, message, response = null, allowRetry = true) {
  const retry = allowRetry && payment?.orderId
    ? '<button class="button button-dark" data-retry-payment>Try payment again</button>'
    : "";
  const verify = response
    ? '<button class="button button-soft" data-verify-payment>Verify payment again</button>'
    : '<button class="button button-soft" data-check-payment>Check payment status</button>';
  showOverlay(`<button class="modal-close" data-close aria-label="Close payment status">×</button><div class="checkout-form"><p class="eyebrow">RAZORPAY SECURE CHECKOUT</p><h2>Payment status</h2><p role="status">${escapeHtml(message)}</p><p class="form-intro">If payment was debited, do not pay again until status is checked. The order remains reserved until payment is confirmed or cancelled by the store.</p><div class="form-actions">${retry}${verify}<button class="button button-soft" data-close>Close for now</button></div></div>`, "checkout-modal");
  document.querySelector("[data-retry-payment]")?.addEventListener("click", () => startRazorpayCheckout(order, payment, items));
  document.querySelector("[data-verify-payment]")?.addEventListener("click", () => verifyRazorpayPayment(order, payment, items, response));
  document.querySelector("[data-check-payment]")?.addEventListener("click", () => checkRazorpayPaymentStatus(order, payment, items));
}

async function verifyRazorpayPayment(order, payment, items, response) {
  showRazorpayStatus(order, payment, items, "Verifying your payment securely…", response);
  try {
    const result = await api(`/api/orders/${encodeURIComponent(order._id)}/payment/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${checkoutAccessToken}` },
      body: JSON.stringify({
        razorpayOrderId: response.razorpay_order_id,
        razorpayPaymentId: response.razorpay_payment_id,
        razorpaySignature: response.razorpay_signature,
      }),
    });
    pendingRazorpayPayment = null;
    await loadProducts();
    showOrderConfirmation(result.order, "Your Razorpay payment was verified and your order is confirmed.");
  } catch (error) {
    showRazorpayStatus(order, payment, items, `Payment is not confirmed yet: ${error.message}`, response);
  }
}

async function checkRazorpayPaymentStatus(order, payment, items) {
  showRazorpayStatus(order, payment, items, "Checking the payment directly with the server…");
  try {
    const result = await api(`/api/orders/${encodeURIComponent(order._id)}/payment/status`, {
      headers: { Authorization: `Bearer ${checkoutAccessToken}` },
    });
    if (result.paymentStatus === "paid") {
      pendingRazorpayPayment = null;
      await loadProducts();
      showOrderConfirmation(result.order, "Your Razorpay payment was verified and your order is confirmed.");
    } else if (result.paymentStatus === "cancelled") {
      pendingRazorpayPayment = null;
      showRazorpayStatus(order, payment, items, "This unpaid order was cancelled by the store.", null, false);
    } else {
      showRazorpayStatus(order, payment, items, "No captured payment was found. You can retry using the same secure order.");
    }
  } catch (error) {
    showRazorpayStatus(order, payment, items, `Payment status could not be checked: ${error.message}`);
  }
}

function buyProduct(product, quantity) {
  checkout([{ productId: product._id, quantity }]);
}

async function renderAdmin() {
  if (!localStorage.getItem(tokenKey)) return renderLogin();
  try {
    const [loadedProducts, loadedOrders] = await Promise.all([api("/api/products"), api("/api/orders")]);
    products = loadedProducts;
    adminOrders = loadedOrders;
    adminDashboard();
  } catch (error) {
    if (localStorage.getItem(tokenKey)) {
      app.innerHTML = `<main class="admin-message"><a class="brand" href="/"><span class="brand-mark">Z</span><span>ZAHID <small>FURNITURES</small></span></a><p class="error-state">${escapeHtml(error.message)}</p><a class="button button-soft" href="/">Back to storefront</a></main>`;
    }
  }
}

function renderLogin(message = "") {
  app.innerHTML = `<main class="login-page"><a class="back-home" href="/">← Back to the store</a><section class="login-art"><div class="login-brand">${header()}</div><div class="login-quote"><p class="eyebrow">A HOME, WELL MADE</p><h1>Spaces that<br />feel like <em>you.</em></h1><p>Thoughtful furniture for the moments that make a house a home.</p></div><span class="login-credit">ZAHID FURNITURES · EST. WITH INTENTION</span></section><section class="login-form-wrap"><div class="login-form"><div class="admin-emblem">Z</div><p class="eyebrow">STORE ADMINISTRATION</p><h2>Welcome back.</h2><p class="login-subtitle">Sign in to manage your collection.</p><form data-login><label>Username<input name="username" autocomplete="username" required placeholder="Your username" /></label><label>Password<input name="password" type="password" autocomplete="current-password" required placeholder="Your password" /></label><p class="form-error" role="alert">${escapeHtml(message)}</p><button class="button button-dark login-submit">Sign in to dashboard <span>↗</span></button></form><p class="login-protected">Protected access · Zahid Furnitures</p></div></section></main>`;
  document.querySelector("[data-login]").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button");
    const errorEl = form.querySelector(".form-error");
    button.disabled = true;
    errorEl.textContent = "";
    const payload = Object.fromEntries(new FormData(form));
    try {
      const result = await api("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
      localStorage.setItem(tokenKey, result.token);
      location.assign("/admin/dashboard");
    } catch (error) {
      errorEl.textContent = error.message;
      button.disabled = false;
    }
  });
}

function adminDashboard() {
  const totalStock = products.reduce((sum, product) => sum + product.quantity, 0);
  const addedThisWeek = products.filter((product) => Date.now() - new Date(product.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000).length;
  const pendingVerificationCount = adminOrders.filter((order) => order.paymentStatus === "awaiting_verification").length;
  app.innerHTML = `<div class="admin-layout">
    <aside class="admin-sidebar"><a class="brand" href="/"><span class="brand-mark">Z</span><span>ZAHID <small>FURNITURES</small></span></a><div class="sidebar-label">WORKSPACE</div><a href="/admin/dashboard" class="side-link selected"><span>◫</span> Overview</a><a href="#orders" class="side-link"><span>◷</span> Orders <span class="side-count">${pendingVerificationCount}</span></a><a href="#products" class="side-link"><span>◧</span> Products <span class="side-count">${products.length}</span></a><div class="sidebar-bottom"><a href="/" class="side-link"><span>↗</span> View storefront</a><button class="side-link sign-out" data-logout><span>⇥</span> Sign out</button><div class="admin-profile"><span class="profile-avatar">A</span><span><strong>Store admin</strong><small>Administrator</small></span><i>●</i></div></div></aside>
    <main class="admin-main"><header class="admin-topbar"><div><span>${new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span><span class="admin-status"><i></i> Store is live</span></div><button class="button button-dark" data-add-product>＋ Add product</button></header>
    <section class="admin-welcome"><p class="eyebrow">YOUR STORE AT A GLANCE</p><h1>Good morning.</h1><p>Here’s what’s happening with your collection today.</p></section>
    <section class="stats-grid"><article class="stat-card"><span class="stat-icon">◧</span><span class="stat-label">Total products</span><strong>${products.length}</strong><small>Pieces in your collection</small><span class="stat-decoration">↗</span></article><article class="stat-card"><span class="stat-icon">⌑</span><span class="stat-label">Available stock</span><strong>${totalStock}</strong><small>Items ready for a new home</small><span class="stat-decoration">↗</span></article><article class="stat-card"><span class="stat-icon">✳</span><span class="stat-label">Manual payments to verify</span><strong>${pendingVerificationCount}</strong><small>Check the submitted transaction reference</small><span class="stat-decoration">↗</span></article></section>
    <section class="admin-orders" id="orders"><div class="admin-section-heading"><div><p class="eyebrow">CUSTOMER CHECKOUTS</p><h2>Orders <span>${adminOrders.length}</span></h2></div></div><div class="table-wrap"><table class="orders-table"><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ITEMS</th><th>TOTAL</th><th>PAYMENT</th><th>STATUS / REFERENCE</th><th></th></tr></thead><tbody>${adminOrderRows(adminOrders)}</tbody></table><div class="admin-empty" ${adminOrders.length ? "hidden" : ""}><span>◷</span><h3>No orders yet.</h3><p>Customer orders will appear here.</p></div></div></section>
    <section class="admin-products" id="products"><div class="admin-section-heading"><div><p class="eyebrow">YOUR CATALOG</p><h2>All products <span>${products.length}</span></h2></div><label class="admin-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input data-admin-search placeholder="Search products..." /></label></div><div class="table-wrap"><table><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>MATERIAL</th><th>PRICE (INR)</th><th>QUANTITY</th><th>STATUS</th><th></th></tr></thead><tbody data-admin-rows>${adminRows(products)}</tbody><div class="admin-empty" ${products.length ? "hidden" : ""}><span>✳</span><h3>Your collection starts here.</h3><p>Add your first product and bring your showroom to life.</p><button class="button button-dark" data-add-product>＋ Add your first product</button></div></table></div></section>
    <footer class="admin-footer">© ${new Date().getFullYear()} Zahid Furnitures <span>Keep making room for what matters.</span></footer></main></div><div id="overlay-root"></div>`;
  document.querySelectorAll("[data-add-product]").forEach((button) => button.addEventListener("click", () => productForm()));
  document.querySelector("[data-logout]").addEventListener("click", () => { localStorage.removeItem(tokenKey); location.assign("/admin"); });
  bindOrderActions();
  document.querySelector("[data-admin-search]").addEventListener("input", (event) => {
    const query = event.target.value.toLowerCase();
    const filtered = products.filter((p) => `${p.productName} ${p.productCategory || "Furniture"} ${p.materialType}`.toLowerCase().includes(query));
    document.querySelector("[data-admin-rows]").innerHTML = adminRows(filtered);
    bindProductActions();
  });
  bindProductActions();
}

function adminOrderRows(orders) {
  const statusLabels = {
    cod_due: "Cash on delivery",
    pending_payment: "Awaiting online payment",
    awaiting_verification: "Verify payment",
    paid: "Payment verified",
    cancelled: "Cancelled",
  };
  return orders.map((order) => {
    const orderNumber = String(order._id).slice(-8).toUpperCase();
    const itemText = order.items.map((item) => `${escapeHtml(item.productName)} × ${item.quantity}`).join("<br />");
    const action = order.paymentStatus === "awaiting_verification"
      ? `<button class="order-action" data-order-action="verify" data-order-id="${escapeHtml(order._id)}">Mark paid</button>`
      : order.paymentStatus === "pending_payment"
        ? `<button class="order-action order-action-secondary" data-order-action="cancel" data-order-id="${escapeHtml(order._id)}">Cancel unpaid</button>`
        : "—";
    const paymentMethod = { cod: "Cash on delivery", upi: "UPI (legacy)", razorpay: "Razorpay" }[order.paymentMethod] || order.paymentMethod;
    const customerDetails = `<strong>${escapeHtml(order.customerName || "Customer")}</strong><br /><a href="${callNumber(order.customerPhone)}" aria-label="Call customer ${escapeHtml(order.customerPhone)}">${escapeHtml(order.customerPhone)}</a><br /><small>${escapeHtml(order.customerAddress || "")}${order.customerLocation ? `<br />${escapeHtml(order.customerLocation)}` : ""}</small>`;
    return `<tr><td>#${escapeHtml(orderNumber)}<small>${new Date(order.createdAt).toLocaleDateString()}</small></td><td>${customerDetails}</td><td>${itemText}</td><td>${money(order.total)}</td><td>${escapeHtml(paymentMethod)}</td><td>${escapeHtml(statusLabels[order.paymentStatus] || order.paymentStatus)}${order.paymentReference ? `<small>Ref: ${escapeHtml(order.paymentReference)}</small>` : ""}</td><td>${action}</td></tr>`;
  }).join("");
}

function bindOrderActions() {
  document.querySelectorAll("[data-order-action]").forEach((button) => button.addEventListener("click", async (event) => {
    const { orderAction, orderId } = event.currentTarget.dataset;
    if (orderAction === "cancel" && !window.confirm("Cancel this unpaid online order and restore its reserved stock? Razorpay orders are checked with the payment service first.")) return;
    event.currentTarget.disabled = true;
    try {
      const result = await api(`/api/orders/${encodeURIComponent(orderId)}/verification`, {
        method: "PATCH",
        body: JSON.stringify({ action: orderAction }),
      });
      adminOrders = await api("/api/orders");
      if (orderAction === "cancel") products = await api("/api/products");
      adminDashboard();
      notify(result.message);
    } catch (error) {
      notify(error.message);
      event.currentTarget.disabled = false;
    }
  }));
}

function adminRows(items) {
  return items.map((product) => `<tr><td><div class="table-product"><img src="${escapeHtml(imageUrl(product.productImage))}" alt="" /><span><strong>${escapeHtml(product.productName)}</strong><small>${escapeHtml(product.description.slice(0, 52))}${product.description.length > 52 ? "…" : ""}</small></span></div></td><td>${escapeHtml(product.productCategory || "Furniture")}</td><td>${escapeHtml(product.materialType)}</td><td>${money(product.price)}</td><td>${product.quantity}</td><td><span class="inventory-pill ${product.quantity ? "" : "out"}"><i></i>${product.quantity ? "In stock" : "Out of stock"}</span></td><td><div class="row-actions"><button data-edit="${escapeHtml(product._id)}" aria-label="Edit ${escapeHtml(product.productName)}">✎</button><button data-delete="${escapeHtml(product._id)}" aria-label="Delete ${escapeHtml(product.productName)}">×</button></div></td></tr>`).join("");
}

function bindProductActions() {
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => productForm(products.find((p) => p._id === button.dataset.edit))));
  document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => deleteProduct(button.dataset.delete)));
}

function productForm(product = null) {
  const editing = Boolean(product);
  showOverlay(`<button class="modal-close" data-close aria-label="Close form">×</button><form class="product-form" data-product-form><p class="eyebrow">${editing ? "REFINE YOUR CATALOG" : "GROW YOUR COLLECTION"}</p><h2>${editing ? "Edit product" : "Add a product"}</h2><p class="form-intro">${editing ? "Update the details of this piece." : "Share a new piece with your customers."}</p><div class="upload-box"><label class="upload-picker"><input type="file" name="productImages" accept="image/png,image/jpeg,image/webp,image/gif" multiple /><span class="upload-icon">↑</span><strong>Choose product photos</strong><small>JPG, PNG, WEBP or GIF · Up to 10 photos · Max 5 MB each</small></label><div class="upload-preview" data-image-previews></div></div><div class="form-grid"><label>Product name<input name="productName" minlength="2" maxlength="100" required value="${escapeHtml(product?.productName || "")}" placeholder="e.g. The Sunday lounge chair" /></label><label>Category<select name="productCategory" required><option value="Furniture" ${product?.productCategory !== "Home Appliances" ? "selected" : ""}>Furniture</option><option value="Home Appliances" ${product?.productCategory === "Home Appliances" ? "selected" : ""}>Home Appliances</option></select></label><label>Material type<input name="materialType" maxlength="60" required value="${escapeHtml(product?.materialType || "")}" placeholder="e.g. Solid oak" /></label><label>Price (INR)<input name="price" type="number" min="0.01" step="0.01" required value="${product?.price ?? ""}" placeholder="0.00" /></label><label>Quantity<input name="quantity" type="number" min="0" step="1" required value="${product?.quantity ?? ""}" placeholder="0" /></label><label class="full-field">Description<textarea name="description" maxlength="1000" required placeholder="Tell us what makes this piece special...">${escapeHtml(product?.description || "")}</textarea></label></div><p class="form-error" data-product-error role="alert"></p><div class="form-actions"><button type="button" class="button button-soft" data-close>Cancel</button><button class="button button-dark" type="submit">${editing ? "Save changes" : "Add to collection"} <span>↗</span></button></div></form>`);
  const form = document.querySelector("[data-product-form]");
  const fileInput = form.querySelector("[name=productImages]");
  const preview = form.querySelector("[data-image-previews]");
  const error = form.querySelector("[data-product-error]");
  let retainedImages = editing ? productImages(product) : [];
  let selectedFiles = [];
  let previewUrls = [];

  const renderImagePreviews = () => {
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
    preview.innerHTML = [
      ...retainedImages.map((image, index) => `<div class="image-preview-item"><img src="${escapeHtml(imageUrl(image))}" alt="Product photo ${index + 1}" /><button type="button" data-remove-existing="${index}" aria-label="Remove photo ${index + 1}">×</button><small>Saved photo</small></div>`),
      ...selectedFiles.map((file, index) => {
        const url = URL.createObjectURL(file);
        previewUrls.push(url);
        return `<div class="image-preview-item"><img src="${escapeHtml(url)}" alt="Selected photo ${index + 1}" /><button type="button" data-remove-selected="${index}" aria-label="Remove selected photo ${index + 1}">×</button><small>New photo</small></div>`;
      }),
    ].join("") || '<span class="upload-empty">No photos selected yet.</span>';
    preview.querySelectorAll("[data-remove-existing]").forEach((button) => button.addEventListener("click", () => {
      retainedImages.splice(Number(button.dataset.removeExisting), 1);
      renderImagePreviews();
    }));
    preview.querySelectorAll("[data-remove-selected]").forEach((button) => button.addEventListener("click", () => {
      selectedFiles.splice(Number(button.dataset.removeSelected), 1);
      renderImagePreviews();
    }));
  };
  renderImagePreviews();
  fileInput.addEventListener("change", () => {
    const incoming = [...fileInput.files];
    fileInput.value = "";
    const images = [...retainedImages, ...selectedFiles, ...incoming];
    const invalidFile = incoming.find((file) => !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size > 5 * 1024 * 1024);
    if (invalidFile) {
      error.textContent = `${invalidFile.name} must be a JPG, PNG, WEBP or GIF image no larger than 5 MB.`;
      return;
    }
    if (images.length > 10) {
      error.textContent = "A product can have up to 10 photos.";
      return;
    }
    selectedFiles.push(...incoming);
    error.textContent = "";
    renderImagePreviews();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("[type=submit]");
    if (retainedImages.length + selectedFiles.length < 1) {
      error.textContent = "Choose at least one product photo.";
      return;
    }
    if (retainedImages.length + selectedFiles.length > 10) {
      error.textContent = "A product can have up to 10 photos.";
      return;
    }
    button.disabled = true;
    error.textContent = "";
    const formData = new FormData(form);
    ["productName", "productCategory", "materialType", "description", "price", "quantity"].forEach((key) => {
      formData.set(key, formData.get(key).trim());
    });
    formData.delete("productImages");
    retainedImages.forEach((image) => formData.append("existingImages", image));
    selectedFiles.forEach((file) => formData.append("productImages", file));
    try {
      await api(editing ? `/api/products/${product._id}` : "/api/products", {
        method: editing ? "PUT" : "POST",
        body: formData,
      });
      document.querySelector("#overlay-root").innerHTML = "";
      products = await api("/api/products");
      adminDashboard();
      notify(editing ? "Product updated." : "Product added to your collection.");
    } catch (requestError) {
      error.textContent = requestError.message;
      button.disabled = false;
    }
  });
}

async function deleteProduct(id) {
  const product = products.find((item) => item._id === id);
  showOverlay(`<button class="modal-close" data-close aria-label="Close dialog">×</button><div class="confirm-modal"><span class="confirm-icon">!</span><p class="eyebrow">REMOVE FROM COLLECTION</p><h2>Delete this piece?</h2><p><strong>${escapeHtml(product?.productName || "This product")}</strong> will be permanently removed from your collection. This action cannot be undone.</p><div class="form-actions"><button class="button button-soft" data-close>Keep product</button><button class="button button-danger" data-confirm-delete>Delete product</button></div></div>`);
  document.querySelector("[data-confirm-delete]").addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api(`/api/products/${id}`, { method: "DELETE" });
      products = await api("/api/products");
      adminDashboard();
      notify("Product deleted.");
    } catch (error) {
      notify(error.message);
      event.currentTarget.disabled = false;
    }
  });
}

document.addEventListener("click", (event) => {
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!link || appPath === "/" || link.target === "_blank" || link.hasAttribute("download") || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const destination = new URL(link.href, location.href);
  if (destination.origin !== location.origin || destination.pathname !== "/") return;
  event.preventDefault();
  history.pushState({ appPath: "/" }, "", `${destination.pathname}${destination.search}${destination.hash}`);
  location.reload();
});

if (appPath.startsWith("/admin")) {
  if (appPath === "/admin" || appPath === "/admin/") renderLogin();
  else renderAdmin();
} else if (/^\/product\/[^/]+\/?$/.test(appPath)) {
  productPage(decodeURIComponent(appPath.split("/")[2]));
} else {
  homePage();
}
