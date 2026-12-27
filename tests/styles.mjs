// Five ways to play, for the simulated player.
export const styles = {
  gloss: { skill: .85, wants: { hands: 1.5, brass: .75 }, prefer: 'hands', masters: [92, 95, 98], fit: [13, 55, 87] },
  stripe: { skill: .7, wants: { kettle: 1.5 }, prefer: 'kettle', masters: [93, 96, 99], fit: [33, 72] },
  machine: { skill: .55, wants: { brass: 1.7, hands: .7 }, prefer: 'brass', masters: [94, 97, 100], fit: [12, 56, 71, 76, 86] },
  middle: { skill: .7, masters: [92, 96, 100] },
  // Buys the first thing they can afford and never touches the recipe.
  naive: { skill: .8, naive: true, masters: [92, 96, 100] },
  clumsy: { skill: .25, look: 3, pauses: .4, masters: [94, 97, 100] },
}
