# Teaching robots to play sports

**What does a robot actually have to learn to make a jump shot, return a smash or save a penalty?**

I started with a basketball problem. If I give a robot the right shooting motion while it’s standing still, what happens when it jumps? The same push now sends the ball too high. Even a perfect copy of the motion can miss.

I built six sports into [Robot](/projects/robot) to try different answers to that problem. Sometimes I trained a network to choose a force. Sometimes a few numbers describing where to stand mattered more than the swing itself.

The replays below use positions recorded in the simulator. I’ve hidden the other players so you can see the contact. Blue traces the hand or racket, and orange follows the ball or shuttle. The crosshair pauses each replay at the moment of contact.

:::robot{type="shot"}

## 1. Basketball

There are six robots on the court. Watch the shooter’s hand over the last **75 milliseconds** before release. That’s how long it has to give the ball its final push.

One second after leaving the hand, the ball drops through the rim. The robot is already back on the floor.

:::

:::robot{type="release"}

### 1.1 The release

I gave a small network six numbers. Three describe where the ball is and three describe how fast it’s moving along each axis. The network picks how hard the hand should push.

I varied the starting conditions over five rounds of training. In this shot the hand applies 47.35 N for nine simulation steps. The ball leaves at 6.65 m/s, angled 52.9° above the floor.

:::

:::robot{type="team"}

### 1.2 Playing 3-on-3

Blue 3 drives toward the basket. Defender 5 comes over to help, leaving Blue 2 almost four metres from the nearest defender. Blue 3 passes out to the wing for an open three.

I trained a team model to compare two receivers and four ways to finish. Rules decide when to pass out of a drive. A separate model times the jump for a rebound.

:::

For the full game, I simulate jumps and collisions with simplified bodies, then solve for the joint angles that put each Unitree G1’s hands and feet in the right places. The grip is assisted. A shooting drill tells me if the robot can hit the shot. I need defenders on the court to find out whether it can get that shot off.

:::robot{type="strike"}

## 2. Badminton

The shuttle is already falling when the robot jumps. It needs to meet the cork high enough to drive it down and still clear the net.

Follow the racket head in blue. The shuttle leaves the strings at 13.53 m/s and clears the net by just 14 cm.

:::

:::robot{type="training"}

### 2.1 Training the smash

I ran 8,000 jumps in MuJoCo. I threw out trials where the robot missed, hit the shuttle the wrong way or put too much load or speed through a joint.

Then I worked backwards. Given the incoming shuttle and the return I wanted, the network learned to pick the racket angle, swing speed and leg extension.

:::

In 128 new trials, the fixed swing and the trained swing both hit every smash downward. Counting successful hits would have made them look identical.

Instead, I measured how far the outgoing velocity was from the one I’d asked for, nine milliseconds after impact. The average error fell from 0.99 to 0.35 m/s. This test isolates the swing. The racket stays fixed in the hand, and horizontal supports help the robot balance.

:::robot{type="table-tennis"}

## 3. Table tennis

A table tennis ball slows down so quickly that aiming with gravity alone sends the return short.

I simulate flight at 480 steps per second. The player predicts the bounce, moves into position and swings. It has to reach the ball with the paddle before it can change the ball’s direction.

:::

:::robot{type="flight"}

### 3.1 Learning to aim

I fitted a correction to the ball’s upward speed from 20 batches of 512 simulated flights. It takes the distance, horizontal speed and contact height as inputs. I left spin out and fixed the paddle in the robot’s grip.

In a separate test I aimed 3.40 m down the table. The correction added nearly a metre per second to the upward speed while leaving the horizontal speed alone.

:::

Across 2,048 test flights, the average landing error fell from 34.45 cm to 0.17 cm. To see if that mattered during a game, I replayed the same 32 matches with the correction off and on. Rallies went from 7.36 to 10.59 paddle contacts per point, including the serve.

:::robot{type="volleyball"}

## 4. Volleyball

A teammate sets the ball. The hitter reads the block, jumps and reaches for a cross-court spike. Here the hand meets the ball 2.72 m above the floor.

I programmed a solver to calculate the outgoing velocity on contact. If the hand misses, the ball keeps falling.

:::

### 4.1 Court position

I trained the team’s positioning in 960 games of self-play. Each round tested twelve formations and kept the best four to guide the next round. The search adjusted six settings, including how deep to stand for a serve and how far to shift toward a set.

Over 40 test games per formation, the trained team returned 99.17% of serves, up from 86.79%. It also made fewer blocks, down from 21.99 to 18.50 per 100 spikes. If I’d only tracked serves, I’d have missed what the team gave up at the net.

:::robot{type="penalties"}

## 5. Penalties

The keeper gets one look at the moving ball before committing to a dive. Here it reads the shot after 142 milliseconds. Its right palm knocks the ball away less than half a second later.

The dive follows a programmed rule. I trained the kicker on the other side of the pitch.

:::

### 5.1 Training the kick

First I took away the goalkeeper and the posts. I varied the boot angle and speed across 10,240 kicks, keeping the 9,191 shots that reached the goal line without bouncing. I used regression to predict the boot’s turn and lift from a target point and a swing speed.

Putting the goalkeeper back in revealed something the aiming test missed. In 100 shootouts, the keeper touched 322 shots, but 140 still went in. The simulation keeps tracking the ball after a deflection.

:::robot{type="dodgeball"}

## 6. Dodgeball

Catching a ball eliminates the thrower. Both palms have to meet the foam ball, the robot has to face it, and the relative speed must stay below 17.6 m/s.

Here the defender catches a sidearm throw travelling at about 15 m/s. Watch the gap between its hands close as the ball arrives.

:::

### 6.1 Throwing distance

I ran 720 matches to tune six decisions, including how far to lead a moving target and when to sidestep. The biggest change was surprisingly simple. The robot moved closer to the centre line, from 2.65 m away to 1.25 m.

The trained team won all 100 games against the starting strategy. When I gave both teams that same approach distance, the trained team won 63. Moving forward explained much of its advantage.

## 7. Following instructions

The sports controllers read positions directly from the simulation. In the [language simulator](https://robots.advay.ca/) I wanted to try a different problem. If I say “walk to blue, then bow” and move the blue marker halfway through, can the robot find it again?

### 7.1 One model, four robots

A frozen MiniLM encoder turns the words into numbers. A smaller network reads them alongside a 96 × 96 overhead image and the robot’s pose. It picks a skill, locates the target and chooses a steering action. A planner remembers that the bow comes last.

I trained the network on 18,554 labelled instructions, synthetic scenes, steering examples and 3,280 frames from eight simulated pick-and-place demonstrations. The biped, quadruped, Spot and twin arms share the network. Each has its own controller to turn a decision into movement.

You can [watch the full recordings](/projects/robot#demo), [try the arena](https://robots.advay.ca/arena) or [read the simulation code](https://github.com/advayc/robot). The [replay notes](/robot-motion/credits.txt) list the seeds, sampling rates and model credits.
