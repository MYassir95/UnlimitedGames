/**
 * One set of marks, cut as if with a chisel: solid masses, mitred corners and no rounding, on a 32 by 32 grid.
 * `cut` fills a shape (a second contour inside it becomes a hole) and `line` draws a stroke two units wide.
 * Every shape takes the colour of the text around it, so a state is shown by the element and not by the drawing.
 */
const cut = (d) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`;
const line = (d, width = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linejoin="miter" stroke-miterlimit="6"/>`;
const arrow = (x, y, angle, length = 18) => `<g transform="translate(${x} ${y}) rotate(${angle})">${line(`M0 0V${-length}`, 1.8)}${cut(`M0 ${-length - 5}L4 ${-length + 2.4}H-4Z`)}${line("M-2.6 1.5L0 -1.5L2.6 1.5", 1.6)}</g>`;

export const SHAPES = {
  // Skills
  "shield-bash": cut("M4 5H18V16C18 21.5 15 25.5 11 28C7 25.5 4 21.5 4 16ZM10 9V23C12.5 21 14 18.6 14 15.5V9Z") + line("M21 9L26 16L21 23M26 10L30 16L26 22"),
  earthsplitter: cut("M16 2L20 9L17.5 13L21 18L15 30L16.4 20L12 15L15 10Z") + cut("M2 27L6 14L11 27ZM21 27L26 14L30 27Z"),
  "last-bastion": cut("M8 8H11V11H14V8H18V11H21V8H24V18C24 23 20.5 26.5 16 29C11.5 26.5 8 23 8 18ZM15 14V24H17V14Z") + line("M4 5C1.6 11 1.6 19 4.5 25M28 5C30.4 11 30.4 19 27.5 25", 1.8),
  "rift-step": cut("M23 3L28 16L23 29L18 16Z") + line("M8 6L12 16L8 26L4 16Z", 1.6) + line("M12 16H19", 1.6),
  "hollow-star": cut("M16 1L19.6 12.4L31 16L19.6 19.6L16 31L12.4 19.6L1 16L12.4 12.4ZM16 11.6A4.4 4.4 0 1 0 16 20.4A4.4 4.4 0 1 0 16 11.6Z") + line("M5 5L9 9M27 5L23 9M5 27L9 23M27 27L23 23", 1.6),
  starfall: cut("M9 17L11 22L16 24L11 26L9 31L7 26L2 24L7 22ZM21 12L22.7 16.3L27 18L22.7 19.7L21 24L19.3 19.7L15 18L19.3 16.3Z") + line("M12 19L18 7M24 14L29 4M13 10L16 3", 1.8),
  "unstable-orb": cut("M16 9A7 7 0 1 0 16 23A7 7 0 1 0 16 9ZM17.5 11L15.5 15.4L19 16.6L14 21.4L15 17.4L12 16Z") + line("M16 2V6M16 26V30M2 16H6M26 16H30M6 6L9 9M23 23L26 26M26 6L23 9M9 23L6 26", 1.8),
  "pinning-shot": cut("M25 3H30V29H25Z") + line("M2 16H19", 2.2) + cut("M25 16L17 11V21Z") + line("M2 11L6 16L2 21M6 11L10 16L6 21", 1.6),
  "fan-of-arrows": arrow(16, 28, 0, 20) + arrow(14.4, 28, -27, 17) + arrow(17.6, 28, 27, 17) + arrow(12.4, 29, -56, 10) + arrow(19.6, 29, 56, 10),
  snare: line("M4 20A12 8 0 0 0 28 20", 2.4) + cut("M4 20L6 9L10 19L13 8L16 19L19 8L22 19L26 9L28 20L25 22H7Z") + cut("M14 24H18V31H14Z"),
  "arrow-rain": arrow(7, 3, 180, 14) + arrow(16, 9, 180, 14) + arrow(25, 3, 180, 14) + line("M4 30H28", 1.8),
  dodge: line("M5 22C5 12 11 7 18 7C23 7 26.5 10 27 14", 2.6) + cut("M22 13.5H31.5L27 21Z") + line("M3 27H20M8 31H16", 1.8),
  // Weapons and basic attacks
  blade: cut("M27 3L28.5 4.5L25 14L13.5 24.5L8 19L18 6.5ZM24 7.5L12.5 19.5L13.2 20.2L24.6 8.2Z") + line("M6 17L15.5 26.5M9 23L4 28", 2.6),
  greatsword: cut("M16 1L19 5V20H13V5ZM15.4 6V18H16.6V6Z") + cut("M7 20H25V23H7ZM14.5 23H17.5V29L16 31L14.5 29Z"),
  axe: cut("M12 4C18 4 24 6 28 11C24 13 21 17 20 21C16 19 12 15 10 12Z") + line("M15 6L5 29", 2.8),
  hammer: cut("M8 3H26L28 8L26 13H8L5 8Z") + line("M16 13V30", 3),
  bow: line("M9 3C22 6 22 26 9 29", 2.6) + line("M9 3V29", 1.3) + line("M4 16H25", 1.8) + cut("M24 12L31 16L24 20Z"),
  quiver: `<g transform="rotate(24 16 16)">${cut("M10 13H22V16H10ZM10 18H22V28L19 31H13L10 28Z")}${line("M13 13V3M19 13V3", 1.8)}${cut("M13 0L16 4V8L13 5.4L10 8V4ZM19 0L22 4V8L19 5.4L16.6 7.4V3.2Z")}</g>`,
  staff: line("M10 30L18 12", 2.6) + cut("M22 1L27 7L22 14L17 7ZM22 4.6L20 7L22 9.6L24 7Z"),
  bolt: cut("M20 1L6 18H14L11 31L26 12H18Z"),
  // Things carried
  heart: cut("M16 29L4 15.5V9L9 4H13L16 7L19 4H23L28 9V15.5ZM15 9L12 15L16 18L14 24L20.5 16.5L17 13.5L18.5 9Z"),
  drop: cut("M16 2C20 9 25 14 25 20A9 9 0 0 1 7 20C7 14 12 9 16 2ZM11 20A5 5 0 0 0 16 25V22.6A2.8 2.8 0 0 1 13.4 20Z"),
  boots: cut("M8 3H18V17L28 22V27H8ZM10.5 6V9H15.5V6Z") + cut("M7 28.5H29V31H7Z"),
  wing: cut("M3 6C13 5 24 9 29 19C24 17 21 17 19 18C21 20 22 21 22 24C18 21 15 20 12 21C13 23 13 24 13 26C8 22 4 15 3 6Z"),
  fang: cut("M7 3H25C25 14 21 24 13 30C14 23 11 18 9 14C7.6 11 7 7 7 3ZM11 6C11 9 12 12 13.4 14.4L15 13.6C13.8 11 13.4 9 13.4 6Z"),
  coal: cut("M11 5L21 4L28 12L26 23L17 29L6 25L4 14ZM12.5 9L8 15L15 17ZM20 8L18 16L24.5 14ZM16.5 19L13.5 25L21.5 23Z"),
  mantle: cut("M16 1C21.4 3.4 22.8 7.4 22 11C26.4 14 28.6 21 29.4 30H19.4L16 19L12.6 30H2.6C3.4 21 5.6 14 10 11C9.2 7.4 10.6 3.4 16 1ZM16 5.4C13.6 7.6 13.2 10 13.8 12.8L16 15.4L18.2 12.8C18.8 10 18.4 7.6 16 5.4Z"),
  gem: cut("M9 4H23L30 13L16 30L2 13ZM11 7L6.6 12H12L14.4 7ZM17.6 7L20 12H25.4L21 7ZM16 8.6L14 12H18ZM7.6 14.6L14 23L12.4 14.6ZM24.4 14.6L18 23L19.6 14.6Z"),
  shield: cut("M16 2L28 6V15C28 22 23 27.5 16 31C9 27.5 4 22 4 15V6ZM16 6L8 8.7V15C8 19.8 11.2 23.8 16 26.6Z"),
  amulet: line("M5 2C6 10 10 14 16 15C22 14 26 10 27 2", 1.8) + cut("M16 14L23 21L16 31L9 21ZM16 18L12.8 21.3L16 26L19.2 21.3Z"),
  ring: cut("M16 10A10 10 0 1 0 16 30A10 10 0 1 0 16 10ZM16 14A6 6 0 1 1 16 26A6 6 0 1 1 16 14Z") + cut("M12 2H20L23 6L16 12L9 6Z"),
  chain: line("M12 4L20 12L14 18L6 10ZM18 14L26 22L20 28L12 20Z", 2.8),
  lantern: line("M11 8V6C11 1 21 1 21 6V8", 2) + cut("M8 8H24V11H8ZM8 27H24V30H8ZM10 12H12V26H10ZM20 12H22V26H20ZM16 13C19 17 19.5 18.6 19.5 21A3.5 3.5 0 0 1 12.5 21C12.5 18.6 14 16 16 13Z"),
  bell: cut("M14 2H18V5C23 6.5 24 11 24.5 17L28 24H4L7.5 17C8 11 9 6.5 14 5ZM11 15V20H13V15Z") + cut("M13 26H19L16 31Z"),
  horn: cut("M3 6L9 3C10 15 17 22 29 22L30 29C14 31 4 22 3 6ZM7.4 13L10.6 11.8L9.8 9L6.4 10.2ZM12 20.6L14.4 17.8L12.6 15.8L10 18.2Z"),
  feather: cut("M29 2C31 12 25 21 14 23L10 27L8 25L11 21C10 11 18 4 29 2ZM24 7L12.6 20.6L14 21.4L25 8Z") + line("M9 25L4 30", 2),
  tome: cut("M5 4H25L27 6V28H7L5 26ZM9 7V22H24V7ZM8 24.4V25.6H24.4V24.4Z") + cut("M16.5 9L20 14.5L16.5 20L13 14.5Z"),
  vial: cut("M12 2H20V5H19V12L26 25L24 30H8L6 25L13 12V5H12ZM15.4 12.8L11 21H21L16.6 12.8Z"),
  mask: cut("M5 4L16 7L27 4V17C27 23 22 28 16 31C10 28 5 23 5 17ZM9 13L14 15V18L9 17ZM23 13L18 15V18L23 17Z"),
  thorn: line("M5 28C14 25 20 17 27 4", 2.8) + cut("M10 25L7 15L14 21ZM18 16L14 5L22 11ZM16 20L28 22L20 14Z"),
  mirror: cut("M16 1C23 1 26 6 26 12C26 18 22 22 18 22.8V31H14V22.8C10 22 6 18 6 12C6 6 9 1 16 1ZM16 4.4C11.4 4.4 9.4 8 9.4 12C9.4 16 12 19.6 16 19.6C20 19.6 22.6 16 22.6 12C22.6 8 20.6 4.4 16 4.4Z") + line("M13 14L18 7", 1.6),
  crown: cut("M3 7L10 14L16 4L22 14L29 7L26 25H6ZM9.4 19V21.6H22.6V19Z") + cut("M6 27H26V30H6Z"),
  hourglass: cut("M6 2H26V5H24C24 11 20 14 18 16C20 18 24 21 24 27H26V30H6V27H8C8 21 12 18 14 16C12 14 8 11 8 5H6ZM11 5C11 7 11.6 8.6 12.6 10H19.4C20.4 8.6 21 7 21 5Z"),
  key: cut("M10 2A7 7 0 0 1 12.6 15.4V26H18V29H12.6V31H8.4V15.4A7 7 0 0 1 10 2ZM10 6A3 3 0 1 0 10 12A3 3 0 1 0 10 6Z") + cut("M13 20H17V23H13Z"),
  root: line("M16 2V13M16 13L8 21L9 30M16 13L24 21L22 30M16 12V31M8 21L3 24M24 21L29 25", 2.2),
  helm: cut("M6 14C6 6 10 2 16 2C22 2 26 6 26 14V28L19 30V18H23V15H9V18H13V30L6 28Z"),
  glove: cut("M8 12L11 3H14V11H15.5V2H18.5V11H20V4H23V13L26 10L28 12L23 21V25H9V20Z") + cut("M9 27H23V30H9Z"),
  eye: cut("M1 16C6 9 11 6 16 6C21 6 26 9 31 16C26 23 21 26 16 26C11 26 6 23 1 16ZM16 10A6 6 0 1 0 16 22A6 6 0 1 0 16 10Z") + cut("M16 12.4L18.4 16L16 19.6L13.6 16Z"),
  knife: cut("M8 21C11 11 18 4 30 2C28 13 21 20 12 24ZM13 19L24 8L14.4 20.4Z") + line("M10 22L3 29", 3.4),
  dagger: cut("M16 1L19.4 6V17H12.6V6ZM15.4 6V15.4H16.6V6Z") + cut("M4 14H7V17.4H25V14H28V21H4ZM14.2 21H17.8V27H14.2Z") + cut("M16 25L19 28L16 31L13 28Z"),
  "toll-knife": cut("M3 15C6 7 13 2 24 1C22 10 16 15 7 18Z") + line("M7 16L2 22", 3) + cut("M22 14A8 8 0 1 0 22 30A8 8 0 1 0 22 14ZM22 17L25.6 22L22 27L18.4 22Z"),
  hook: cut("M9 1H27V5.4H9Z") + line("M18 5V17C18 25 7.6 25 7.6 16.4", 3) + cut("M3 18.6L7.6 8L12.2 18.6Z"),
  net: line("M4 6L26 28M13 4L28 19M4 15L17 28M28 6L6 28M19 4L4 19M28 15L15 28", 1.7) + cut("M4 1L8 5L4 9L0 5ZM28 1L32 5L28 9L24 5ZM4 23L8 27L4 31L0 27ZM28 23L32 27L28 31L24 27Z"),
  shards: cut("M13 1L18 11L13 20L9 10ZM25 7L29 14L20 23L19 14ZM5 14L11 22L9 30L3 23ZM17 23L25 24L20 31L14 28Z"),
  bowl: cut("M2 15H30C30 21.6 26 26 20.4 27.2V30H11.6V27.2C6 26 2 21.6 2 15ZM6.4 18C7.4 21 10 23.6 13.4 24.4L10.4 18Z") + cut("M16 2L20.4 7.4L16 12.8L11.6 7.4Z"),
  purse: cut("M10 2L13 4L16 2L19 4L22 2L20 8.6H12ZM11 10.6H21C26 14 29 19 29 24C29 28.4 25 30 16 30C7 30 3 28.4 3 24C3 19 6 14 11 10.6ZM16 14.6L11.6 20.4L16 26.2L20.4 20.4Z"),
  lash: line("M3 29L11 21", 4) + line("M11 21C19 13 8 8 15 4C23 0.6 29 9 22 12.6C16 15.6 18 22 24 21L27 27", 2) + cut("M24 25L31 26L28 31Z"),
  coat: cut("M10 1H12.6L16 6.4L19.4 1H22L29 6.6L26.4 13L23 11V17H9V11L5.6 13L3 6.6Z") + cut("M8.6 19.4H23.4L27 31H18L16 23.6L14 31H5Z"),
  nail: cut("M8 2H24V6.6H18.8V23L16 31L13.2 23V6.6H8Z"),
  spur: line("M2 9C10 5 17 8 18.6 16", 3) + cut("M21 13L22.8 17.6L27.6 16.4L25.6 21L30 23.4L25.2 25L25.6 30L21.6 27L17.6 30L18 25L13.2 23.4L17.6 21L15.6 16.4L20 17.6ZM21.6 20.4L19.6 22.8L21.6 25.2L23.6 22.8Z"),
  censer: line("M16 1L7.6 14M16 1L24.4 14M16 1V9", 1.7) + cut("M12 9H20L22 13H10ZM5 15H27L23.4 25H8.6ZM11 17.4L13 22.6H15V17.4ZM17 17.4V22.6H19L21 17.4ZM11 27H21V30H11Z"),
  lens: cut("M13 2A11 11 0 1 0 13 24A11 11 0 1 0 13 2ZM13 5.4A7.6 7.6 0 1 1 13 20.6A7.6 7.6 0 1 1 13 5.4Z") + line("M20.4 20.4L30 30", 4) + line("M9 13L14.6 8.4", 1.7),
  pack: line("M10 11V8C10 1.6 22 1.6 22 8V11", 2.4) + cut("M5 10H27L29 30H3ZM7.8 13L9 19H14V22.4H18V19H23L24.2 13Z"),
  // Fire, death and the vault's own signs
  flame: cut("M17 1C18 8 26 12 26 20.5C26 27 21.5 31 16 31C10.5 31 6 27 6 20.5C6 16 9 13.6 10.4 10C12 11.4 12.6 13 12.8 15C15.6 11.6 17.4 7 17 1ZM16 18C15 21 12 22 12 25A4 4 0 0 0 20 25C20 22 17 21 16 18Z"),
  sigil: line("M16 2L30 16L16 30L2 16Z", 2) + cut("M16.6 7C17 12 22 13.6 22 18.6C22 22 19.4 24.4 16 24.4C12.6 24.4 10 22 10 18.6C10 16 11.6 14.8 12.4 12.6C13.6 13.6 13.8 14.4 14 15.6C15.8 13 16.8 10.6 16.6 7Z"),
  skull: cut("M16 2C23 2 28 6.6 28 13.5C28 18 26 21 23 22.6V29H19.4V25.6H17.4V29H14.6V25.6H12.6V29H9V22.6C6 21 4 18 4 13.5C4 6.6 9 2 16 2ZM11 11L8 14.4L11 18L14.4 15ZM21 11L17.6 15L21 18L24 14.4Z"),
  horned: cut("M2 2C3 8 6 10 9 10.4C11 8.6 13.4 8 16 8C18.6 8 21 8.6 23 10.4C26 10 29 8 30 2C32 9 30 14 26 16V21L21 25V30H11V25L6 21V16C2 14 0 9 2 2ZM11 16L14.4 20H11L9.4 18ZM21 16L17.6 20H21L22.6 18Z"),
  star: cut("M16 1L19.4 12.6L31 16L19.4 19.4L16 31L12.6 19.4L1 16L12.6 12.6Z"),
  moon: cut("M20 2C12 3 6 9 6 16.5C6 24 12 30 20 30C23 30 25.6 29 27.6 27.4C19 27 14 22 14 15.6C14 9.6 16.4 5 20 2Z"),
  spread: cut("M16 1C17 8 23.6 11.4 23.6 18.6A7.6 7.6 0 0 1 8.4 18.6C8.4 13 14 9 16 1ZM16 14C15 17 12.8 17.6 12.8 20A3.2 3.2 0 0 0 19.2 20C19.2 17.6 17 17 16 14Z") + cut("M5 19C5.6 22.4 9 23.6 9 27A4 4 0 0 1 1 27C1 24.4 4 22.6 5 19ZM27 19C27.6 22.4 31 23.6 31 27A4 4 0 0 1 23 27C23 24.4 26 22.6 27 19Z"),
  burst: cut("M16 1L18.8 9.6L26.6 5.4L22.4 13.2L31 16L22.4 18.8L26.6 26.6L18.8 22.4L16 31L13.2 22.4L5.4 26.6L9.6 18.8L1 16L9.6 13.2L5.4 5.4L13.2 9.6ZM16 11.4L11.4 16L16 20.6L20.6 16Z"),
  shade: cut("M20.4 2C24.6 3.6 25.4 7.6 24.4 11C28.6 14.4 30 21.6 30 30H12.6C12.6 21.6 13.6 14.4 16.6 11C15.6 7.6 16.6 3.6 20.4 2Z") + line("M11.4 5C8.4 6.6 8 9.6 9 12.4C5.4 15.6 4 22 4 29H9.6", 1.8),
  // What a blow does
  target: cut("M16 5A11 11 0 1 0 16 27A11 11 0 1 0 16 5ZM16 8A8 8 0 1 1 16 24A8 8 0 1 1 16 8Z") + line("M16 1V11M16 21V31M1 16H11M21 16H31", 2.2) + cut("M16 13L19 16L16 19L13 16Z"),
  shock: cut("M16 10.6L20 16L16 21.4L12 16Z") + line("M9.4 9C5.8 13 5.8 19 9.4 23M22.6 9C26.2 13 26.2 19 22.6 23", 2.4) + line("M5 4C-0.4 11 -0.4 21 5 28M27 4C32.4 11 32.4 21 27 28", 2),
  crack: cut("M14 2.6L4 6V15C4 22 8.4 27.2 14.6 30.4L12.4 22L17 16.6L11.4 11Z") + cut("M18 2.6L28 6V15C28 22 23.6 27.2 18.4 30L16.6 23L21.4 16.6L15.8 10.4Z"),
  breach: cut("M2 12.6H17V6L30 16L17 26V19.4H2Z") + line("M10 1V9M10 23V31", 3),
  // What the vault offers
  chest: cut("M4 12C4 7 7 5 11 5H21C25 5 28 7 28 12V14H19V12H13V14H4ZM4 16H13V20H19V16H28V28H4Z"),
  scales: line("M16 3V28M9 29H23M5 8H27M7 8L3 19H11ZM25 8L21 19H29Z", 2) + cut("M2 19H12L10 23H4ZM20 19H30L28 23H22Z"),
  shrine: cut("M3 27H29V30H3ZM6 22H26V25H6ZM9 12H12V21H9ZM20 12H23V21H20Z") + cut("M16 2C16.6 6 20 7.6 20 11.4A4 4 0 0 1 12 11.4C12 8.6 15.4 6.6 16 2Z") + cut("M14.6 16H17.4V21H14.6Z"),
  portal: line("M5 30V15C5 8 9.6 3 16 3C22.4 3 27 8 27 15V30", 2.8) + cut("M16 9L20 16L16 30L12 16Z"),
  coin: cut("M16 4A12 12 0 1 0 16 28A12 12 0 1 0 16 4ZM16 7.4A8.6 8.6 0 1 1 16 24.6A8.6 8.6 0 1 1 16 7.4Z") + cut("M16 10L20 16L16 22L12 16Z"),
  // What a passive changes
  force: cut("M16 1L19.6 5.5V20H12.4V5.5Z") + cut("M6 20H26V23.4H6ZM14.2 23.4H17.8V31H14.2Z"),
  vigor: cut("M12.4 4H19.6V12.4H28V19.6H19.6V28H12.4V19.6H4V12.4H12.4Z"),
  reach: line("M4 28L24 8", 2.4) + cut("M29 3L27 14L18 5Z") + line("M4 20V28H12", 2.4),
  haste: cut("M3 6H10L17 16L10 26H3L10 16ZM15 6H22L29 16L22 26H15L22 16Z"),
  focus: cut("M16 2L27 16L16 30L5 16ZM16 8L10 16L16 24L22 16Z") + cut("M16 12.4L18.8 16L16 19.6L13.2 16Z"),
  keystone: cut("M9 3H23L29 24L22 29H10L3 24ZM12 7L7.6 22.4L11.4 25.2H20.6L24.4 22.4L20 7Z") + cut("M16 10L19 15L16 21L13 15Z"),
  // Interface
  tree: line("M16 30V18M16 20L7 13M16 18L25 11M16 18V9", 2.2) + cut("M16 2L20 6L16 10L12 6ZM6 8L10 12L6 16L2 12ZM26 6L30 10L26 14L22 10Z"),
  lock: cut("M6 14H26V29H6ZM16 17.6A2.4 2.4 0 0 0 14.8 22V26H17.2V22A2.4 2.4 0 0 0 16 17.6Z") + line("M10.4 14V9C10.4 2.4 21.6 2.4 21.6 9V14", 2.6),
  check: line("M5 17L13 25L28 7", 3.4),
  cross: line("M6 6L26 26M26 6L6 26", 3),
  menu: line("M5 8H27M5 16H27M5 24H27", 2.6),
  stone: cut("M10 3H22L30 11V21L22 29H10L2 21V11ZM11.2 6L5 12.2V19.8L11.2 26H20.8L27 19.8V12.2L20.8 6Z") + cut("M16 10L21 16L16 22L11 16Z"),
};

/** What stands for each entry, by id. Anything new is matched by KEYWORDS until it is added here. */
export const ICON_OF = {
  // Items and relics
  cinder: "blade", coal: "coal", mantle: "mantle", pitch: "vial", longbow: "bow", quiver: "quiver", hook: "hook", rosary: "shards",
  boots: "boots", bramble: "thorn", gallows: "knife", net: "net", dagger: "dagger", stride: "wing", ward: "amulet", mirror: "mirror",
  hammer: "hammer", fang: "fang", bell: "bell", hood: "mask", tollknife: "toll-knife", bowl: "bowl", coin: "coin", aegis: "shield",
  heart: "heart", leech: "drop", cord: "lash", bloodstone: "gem", candle: "lantern", censer: "censer", phial: "vial", psalter: "tome",
  lens: "lens", spurs: "spur", surcoat: "coat", brand: "target",
  kiln: "burst", lodestone: "unstable-orb", fork: "staff", bodkin: "bolt", piton: "pinning-shot", tether: "chain", gauntlet: "glove", ram: "shield-bash", pennon: "haste", backbiter: "breach",
  "oath:glass": "shards", "oath:duel": "dagger", "oath:road": "boots", "oath:hunger": "fang", "oath:vigil": "lantern", "oath:hoard": "purse", "oath:ember": "flame", "oath:flesh": "drop",
  "relic:ember": "sigil", "relic:purse": "purse", "relic:hourglass": "hourglass", "relic:feather": "feather", "relic:nail": "nail",
  "relic:shroud": "mantle", "relic:primer": "tome", "relic:jaw": "fang", "relic:anvil": "crack", "relic:knot": "net",
  // Passives
  fury: "axe", bulwark: "shield", fortitude: "helm", "iron-oath": "keystone", precision: "eye", pursuit: "boots", "glass-cannon": "mirror",
  onslaught: "blade", "swift-strikes": "wing", sunder: "crack", aftershock: "shock", kindling: "flame", wildfire: "spread", splinters: "shards", barbs: "thorn", cull: "skull",
  "warden-guard": "shield", "warden-riposte": "greatsword", "warden-bastion": "last-bastion", "warden-reprisal": "bell", "warden-weight": "hammer", "warden-break": "breach",
  "arcanist-spark": "bolt", "arcanist-flare": "star", "arcanist-pyre": "flame", "arcanist-conflagration": "burst", "arcanist-afterimage": "shade", "arcanist-clarity": "hourglass",
  "ranger-trail": "feather", "ranger-volley": "quiver", "ranger-stalker": "bow", "ranger-longshot": "lens", "ranger-quarry": "target", "ranger-snare": "root",
  // Permanent web: the nodes with a name of their own
  "raised-shield": "shield", "moving-wall": "boots", "shatter-guard": "shock", "turned-blade": "hourglass", "walking-fortress": "last-bastion", "heavier-blows": "hammer", "all-or-nothing": "crack",
  counterstep: "dagger", "opening-read": "eye", "answering-blow": "blade", "unbroken-rhythm": "chain", "stone-patience": "hourglass", "quick-hands": "glove", flawless: "gem",
  "light-step": "feather", "blind-side": "knife", "long-stride": "boots", "far-reach": "reach", restless: "wing", "long-hunt": "haste", "shadow-step": "shade",
  "old-lessons": "tome", "quick-study": "focus", "deep-stock": "scales", "map-of-ashes": "lantern", "heavy-purse": "purse", "guarded-hoard": "chest", "pilgrims-vow": "shrine",
  reliquary: "chest", tollhouse: "scales", "old-debts": "coin",
  "first-tithe": "flame", "crowned-foes": "crown", "trophy-hunter": "fang", "risen-guardians": "horned", "giant-slayer": "axe", "no-quarter": "skull", "long-night": "moon", "lean-years": "bowl", tithe: "coin",
  "bared-blade": "blade", "first-blood": "drop", "finishing-cut": "axe", cornered: "fang", "blood-price": "vial", "hardened-hides": "coat", "burning-low": "coal",
  "kept-flame": "flame", "banked-coals": "coal", "carrion-warmth": "bowl", "second-breath": "heart", "cold-hearth": "mantle", "thin-air": "feather", "last-ember": "lantern",
  "shield-step": "dagger", "restless-dead": "wing", "thick-blood": "drop", "split-shields": "helm",
  // Families of items, for one that has nothing closer
  fire: "flame", splinter: "shards", snare: "root", riposte: "dagger", breaker: "crack", gold: "coin", blood: "drop", hunt: "target",
  // Offers, statuses and kinds of entry
  treasure: "chest", shop: "scales", elite: "horned", event: "shrine", ambush: "chest", champion: "crown", ring: "ring", vigil: "lantern", bell: "bell",
  root: "root", slow: "hourglass", mark: "eye", burn: "flame", stagger: "star", guard: "shield",
  hardship: "skull", relic: "sigil", skill: "hollow-star", secondary: "star", skill1: "hollow-star", skill2: "star", ultimate: "sigil", item: "stone", passive: "stone",
  notable: "focus",
  // The basic attacks
  warden: "greatsword", arcanist: "staff", ranger: "bow",
};

/** The first word found in an unknown entry's icon, id or name decides, so more telling words come first. */
export const KEYWORDS = [
  ["greatsword|claymore", "greatsword"], ["bow|longbow", "bow"], ["quiver|arrow|fletch|shaft|volley", "quiver"], ["staff|wand|rod|sceptre|scepter", "staff"],
  ["hammer|maul|mace|anvil", "hammer"], ["axe|cleaver|hatchet", "axe"], ["blade|sword|knife|dagger|edge|razor|sabre", "blade"],
  ["boot|greave|sandal|tread|heel|spur|stirrup|sole", "boots"], ["wing|wind|gale|swift", "wing"], ["fang|tooth|claw|talon|tusk", "fang"], ["feather|quill|plume|raven|crow", "feather"],
  ["mantle|cloak|cape|shroud|veil|hood|robe", "mantle"], ["shield|bulwark|aegis|buckler|rampart|bastion|wall|plate|mail", "shield"], ["helm|visor|skullcap", "helm"], ["glove|gauntlet|fist|hand|grip|bracer", "glove"],
  ["ring|band|signet", "ring"], ["chain|link|shackle|manacle|fetter|tether", "chain"], ["lantern|lamp|candle|wick|beacon", "lantern"], ["bell|toll|knell|chime", "bell"], ["horn|call", "horn"],
  ["tome|book|page|script|hymn|litany|psalm|verse", "tome"], ["vial|flask|oil|draught|tonic|phial|chalice|cup|censer|incense|urn", "vial"], ["mask|face|visage", "mask"], ["thorn|nail|spike|needle|briar|bramble|barb", "thorn"],
  ["mirror|glass|shard|reflect", "mirror"], ["crown|king|queen|regal|throne|circlet|diadem", "crown"], ["hourglass|sand|clock|time", "hourglass"], ["key|latch", "key"], ["coin|purse|gold|toll|tithe|debt", "coin"],
  ["skull|bone|death|grave|corpse|marrow", "skull"], ["moon|night|dusk", "moon"], ["star|sky|comet|void|rift", "star"], ["storm|spark|lightning|thunder|bolt", "bolt"],
  ["blood|vein|bleed", "drop"], ["heart|pulse", "heart"], ["eye|sight|gaze|watch|mark", "eye"], ["gem|jewel|stone|crystal|opal|garnet", "gem"], ["coal|soot|slag|clinker", "coal"],
  ["root|vine|snare|trap", "root"], ["amulet|charm|talisman|pendant|locket|ward|token|idol", "amulet"],
  ["ember|cinder|flame|fire|ash|burn|pyre|kindle|torch|brand|blaze", "flame"], ["focus|mind|will|calm", "focus"], ["sigil|seal|rune|oath|vow", "sigil"],
].map(([words, shape]) => [new RegExp(`(^|[^a-z])(${words})(e?s)?(?![a-z])`, "i"), shape]);
