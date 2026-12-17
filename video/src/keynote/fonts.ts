import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Inter Display per i titoli (disegnata per i corpi grandi), Inter per l'interfaccia,
// Montserrat ExtraBold per il logotipo "Endless" (come nel logo del server).
const f = (family: string, file: string, weight: string) => loadFont({ family, url: staticFile(file), weight });

f("Inter Display", "fonts/k/InterDisplay-Medium.ttf", "500");
f("Inter Display", "fonts/k/InterDisplay-SemiBold.ttf", "600");
f("Inter Display", "fonts/k/InterDisplay-Bold.ttf", "700");
f("Inter Display", "fonts/k/InterDisplay-ExtraBold.ttf", "800");
f("Inter", "fonts/k/Inter-Regular.ttf", "400");
f("Inter", "fonts/k/Inter-Medium.ttf", "500");
f("Inter", "fonts/k/Inter-SemiBold.ttf", "600");
f("Montserrat", "fonts/Montserrat-ExtraBold.ttf", "800");

export const DISPLAY = "'Inter Display', Inter, sans-serif";
export const UI = "Inter, sans-serif";
export const BRAND = "Montserrat, sans-serif";
