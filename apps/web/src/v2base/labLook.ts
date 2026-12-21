/**
 * The development labs' scene colours (`v2-gallery.html?view=fx-lab`, `ship-lab`): a battle-dark floor and grid, the
 * studio's cold key light, and the stand-in colours the fx lab compares. Scene colours live with the game's look
 * (`v2base`), not in the interface's tokens.
 */
export const LAB = {
  floor: '#1b2330', grid: '#2c3747', gridFine: '#242e3c', key: '#7cc8ff',
  dust: '#8f95a0', spikes: '#b8a898', smoke: '#7d7468', ember: '#ffb070',
  /** The fx lab's bomb stand-ins and the rocket lab's black space with its cold rim light. */
  bombFire: '#ff7a2a', bombMark: '#ff4a26', space: '#03050a', rim: '#7fb6ff',
} as const;
