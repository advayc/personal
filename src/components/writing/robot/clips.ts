export const clips = {
  shot: {
    title: "Jump shot",
    figure: 1,
    height: 490,
    sport: "basketball",
    event: "Release",
    description: "The orange shot path peaks at 4.06 metres and falls through the hoop.",
  },
  strike: {
    title: "Jump smash",
    figure: 4,
    height: 490,
    sport: "badminton",
    event: "Impact",
    description: "The blue line traces the racket and the orange line follows the shuttle over the net.",
  },
  "table-tennis": {
    title: "Forehand",
    figure: 6,
    height: 385,
    sport: "table-tennis",
    event: "Contact",
    description:
      "The ball bounces once on the near side and once beyond the net after the robot's forehand.",
  },
  volleyball: {
    title: "Spike",
    figure: 8,
    height: 420,
    sport: "volleyball",
    event: "Spike",
    description: "The right hand meets the set above the net and drives a cross-court spike.",
  },
  penalties: {
    title: "Penalty save",
    figure: 9,
    height: 365,
    sport: "penalties",
    event: "Save",
    description: "The keeper dives right and parries the ball away from the goal.",
  },
  dodgeball: {
    title: "Catch",
    figure: 10,
    height: 370,
    sport: "dodgeball",
    event: "Catch",
    description: "The defender steps into a sidearm throw and traps it with both hands.",
  },
} as const;
export type Clip = keyof typeof clips;
