// Tamale areas used for drop-off agents and Collection Days (demo list).
export const AREAS = [
  "Lamashegu",
  "Aboabo",
  "Kalpohin",
  "Sakasaka",
  "Vittin",
  "Nyohini",
  "Changli",
  "Kukuo",
  "Tishigu",
  "Gumani",
  "Kanvili",
  "UDS City Campus",
];

// Partner drop-off agents (demo): repair shops, schools and shops.
export const AGENTS: Record<string, { name: string; landmark: string; type: string }> = {
  Lamashegu: { name: "Lamashegu Phone Repairs", landmark: "near Lamashegu market", type: "Repair shop" },
  Aboabo: { name: "Aboabo Mobile Fix", landmark: "Aboabo main road", type: "Repair shop" },
  Kalpohin: { name: "Kalpohin JHS", landmark: "school gate", type: "School" },
  Sakasaka: { name: "Sakasaka Electronics", landmark: "opposite the mosque", type: "Shop" },
  Vittin: { name: "Vittin Tech Repairs", landmark: "Vittin junction", type: "Repair shop" },
  Nyohini: { name: "Nyohini Phone Centre", landmark: "Nyohini lorry station", type: "Repair shop" },
  Changli: { name: "Changli Community Library", landmark: "Changli park", type: "Community point" },
  Kukuo: { name: "Kukuo Gadget Clinic", landmark: "Kukuo roundabout", type: "Repair shop" },
  Tishigu: { name: "Tishigu Repairs", landmark: "Tishigu market", type: "Repair shop" },
  Gumani: { name: "Gumani SHS", landmark: "school gate", type: "School" },
  Kanvili: { name: "Kanvili Phone World", landmark: "Kanvili junction", type: "Repair shop" },
  "UDS City Campus": { name: "AppCyclers desk, UDS City Campus", landmark: "student centre", type: "Campus point" },
};

export function nextSaturday(from = new Date()): string {
  const d = new Date(from);
  const add = (6 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + add);
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}
