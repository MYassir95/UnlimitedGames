export function updateHud(element, { score, title = "Find the target" }) {
  if (!element) return;
  const titleElement = element.querySelector("#game-title");
  const scoreElement = element.querySelector("#score");
  if (titleElement) titleElement.textContent = title;
  if (scoreElement) scoreElement.textContent = `Score: ${score}`;
}
