(function () {
	var root = document.documentElement;
	var now = window.NOW || {};

	// Theme: stored choice > system preference. Storage may be blocked, so guard it.
	function stored() { try { return localStorage.getItem("theme"); } catch (e) { return null; } }
	function store(v) { try { localStorage.setItem("theme", v); } catch (e) {} }

	var toggle = document.getElementById("theme-toggle");
	function applyTheme(t) {
		root.setAttribute("data-theme", t);
		if (toggle) toggle.setAttribute("aria-pressed", t === "light" ? "true" : "false");
	}
	applyTheme(stored() || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
	if (toggle) toggle.addEventListener("click", function () {
		var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
		applyTheme(next);
		store(next);
	});

	// "Currently" strip.
	document.querySelectorAll("[data-now]").forEach(function (el) {
		var v = now[el.getAttribute("data-now")];
		if (v) el.textContent = v;
	});

	// Years of experience, so it never goes stale.
	document.querySelectorAll("[data-years-since]").forEach(function (el) {
		el.textContent = new Date().getFullYear() - Number(el.getAttribute("data-years-since"));
	});

	// Reveal on scroll (content stays visible without JS or with reduced motion).
	var items = document.querySelectorAll(".reveal");
	if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
		root.classList.add("js-reveal");
		var io = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
			});
		}, { threshold: 0.12 });
		items.forEach(function (el) { io.observe(el); });
	}
})();
