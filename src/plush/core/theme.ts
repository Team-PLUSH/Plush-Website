import type { Cleanup } from "../types";
import { centreOf, switchThemeWithReveal } from "./view-transition";

const STORAGE_KEY = "plush-theme";

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
}

export function mountTheme(): Cleanup {
  const themeBtn = document.getElementById("themeToggle");
  applyTheme(localStorage.getItem(STORAGE_KEY) === "dark");

  if (!themeBtn) return () => {};

  // The new theme spreads out in a circle from the button.
  const onToggle = () =>
    switchThemeWithReveal(
      () => applyTheme(!document.documentElement.classList.contains("dark")),
      centreOf(themeBtn),
    );
  themeBtn.addEventListener("click", onToggle);
  return () => themeBtn.removeEventListener("click", onToggle);
}
