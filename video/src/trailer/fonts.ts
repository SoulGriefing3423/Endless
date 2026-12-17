import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Gli stessi font delle immagini del bot.
loadFont({ family: "Inter", url: staticFile("fonts/Inter-Medium.otf"), weight: "500" });
loadFont({ family: "Inter", url: staticFile("fonts/Inter-SemiBold.otf"), weight: "600" });
loadFont({ family: "Montserrat", url: staticFile("fonts/Montserrat-Bold.ttf"), weight: "700" });
loadFont({ family: "Montserrat", url: staticFile("fonts/Montserrat-ExtraBold.ttf"), weight: "800" });

export const SANS = "Inter, sans-serif";
export const BRAND = "Montserrat, sans-serif";
