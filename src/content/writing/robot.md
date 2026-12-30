# Teaching robots to play sports

**What does a robot actually have to learn to make a jump shot, return a smash or save a penalty?**

I started with a basketball problem. If I give a robot the right shooting motion while it’s standing still, what happens when it jumps? The same push now sends the ball too high. Even a perfect copy of the motion can miss.

I built seven sports into [Robot](/projects/robot) to try different answers to that problem. Sometimes I trained a network to choose a force. Sometimes a few numbers describing where to stand mattered more than the swing itself.

The replays below use positions recorded in the simulator. I’ve hidden the other players so you can see the contact. Blue traces the hand, racket or bat, and orange follows the ball or shuttle. The crosshair pauses each replay at the moment of contact.

:::robot{type="shot"}

## 1. Basketball

There are six robots on the court. Watch the shooter’s hand over the last **75 milliseconds** before release. That’s how long it has to give the ball its final push.

The wrist keeps bending after the ball leaves the hand. The ball peaks at 4.06 m and drops through the rim one second after release. By then the robot is back on the floor.

:::

:::robot{type="release"}

### 1.1 The release

I gave a small network six numbers. Three describe where the ball is and three describe how fast it’s moving along each axis. The network picks how hard the hand should push.

I varied the starting conditions over five rounds of training. In this shot the hand applies 47.35 N for nine simulation steps. The ball leaves at 6.65 m/s, angled 52.9° above the floor.

:::

:::robot{type="team"}

### 1.2 Playing 3-on-3

Blue 3 drives toward the basket. Defender 5 comes over to help. Now the nearest defender is 3.79 m away from Blue 2. Blue 3 passes out to the wing for an open three.

I trained a team model to compare two receivers and four ways to finish. Rules decide when to pass out of a drive. A separate model times the jump for a rebound.

:::

For the full game, I simulate jumps and collisions with simplified bodies, then solve for the joint angles that put each Unitree G1’s hands and feet in the right places. The grip is assisted. A shooting drill tells me if the robot can hit the shot. I need defenders on the court to find out whether it can get that shot off.

:::robot{type="strike"}

## 2. Badminton

The shuttle is already falling when the robot jumps. Watch the free arm reach up as the racket elbow draws back. The legs switch places in the air and the torso unwinds, driving the racket into the cork.

Follow the racket head in blue. The shuttle leaves the strings at 15.07 m/s and clears the net by 17 cm.

:::

:::robot{type="training"}

### 2.1 Training the smash

In an earlier drill I ran 8,000 jumps in MuJoCo. I threw out trials where the robot missed, hit the shuttle the wrong way or put too much load or speed through a joint. That left 5,774 jumps for training and 1,434 for choosing which round to keep.

Then I worked backwards. Given the incoming shuttle and the return I wanted, the network learned to pick the racket angle, swing speed and leg extension.

:::

On 128 more feeds in that drill, the fixed swing and the trained swing both hit every smash downward. Counting successful hits would have made them look identical.

Instead, I measured how far the outgoing velocity was from the one I’d asked for, nine milliseconds after impact. The average error fell from 0.99 to 0.35 m/s. This test isolates the swing. The racket stays fixed in the hand, and horizontal supports help the robot balance.

:::robot{type="table-tennis"}

## 3. Table tennis

Watch the hips turn before the shoulders on this forehand. The paddle brushes up the back of the ball, sending it away at 7.25 m/s with topspin.

Topspin bends the flight down. When the ball hits the table, friction changes both its speed and its spin. I simulate that motion at 480 steps per second so the receiver can predict the bounce and plant a foot before swinging.

:::

:::robot{type="flight"}

### 3.1 Learning to aim

In an earlier experiment I left out spin to isolate air resistance. I fitted a correction to the ball’s upward speed from 20 batches of 512 simulated flights. It takes the distance, horizontal speed and contact height as inputs.

Here I aimed 3.40 m down the table. Aiming with gravity alone left the ball 56.5 cm short. Raising the upward speed from 2.49 to 3.45 m/s brought it within a millimetre of the target.

:::

Across 2,048 test flights without spin, the average landing error fell from 34.45 cm to 0.17 cm.

I then replayed 32 best-of-three matches in the current simulator. Both runs included spin. Switching on the correction raised the average rally from 10.51 to 13.65 paddle contacts, including the serve. The misses changed too. Net faults fell from 1,154 to 228, while shots out rose from 87 to 922.

:::robot{type="volleyball"}

## 4. Volleyball

As the set rises, the hitter reaches up with the left arm and draws the right shoulder back. The left arm tucks as the right hand accelerates into the spike. It meets the ball 2.72 m above the floor and sends it cross-court at 15.66 m/s.

I programmed a solver to calculate the outgoing velocity on contact. A fast spike can cross a blocker’s hand between simulation steps, so I check the whole path against the moving palms and forearms.

:::

### 4.1 Court position

I trained the team’s positioning in 960 games of self-play. Each round tested twelve formations and kept the best four to guide the next round. The search adjusted six settings, including how deep to stand for a serve and how far to shift toward a set.

I tested each formation in 40 more games of self-play using the same seeds. Successful serve receptions rose from 96.71% to 99.72%. The robots also made more digs in the backcourt, up from 53.90 to 61.47 per 100 spikes. At the net, blocks fell from 38.70 to 34.41 per 100 spikes.

:::robot{type="penalties"}

## 5. Penalties

The ball leaves the boot at 22.40 m/s. After 142 milliseconds the keeper gets one look at the moving ball and commits to a dive. Watch the far foot push off first. The foot on the diving side gives the last push, and the right palm turns the shot away.

I programmed the dive and trained the kicker.

:::

### 5.1 Training the kick

The kicker takes five steps and plants the left boot 125 milliseconds before impact. To train the aim, I took away the goalkeeper and the posts. Of 10,240 kicks, 9,344 reached the line without bouncing.

I used regression to predict the boot’s turn and lift from a target point and a swing speed. I tested each round on the same 256 targets. Round seven had the smallest error, so I kept that model. It had seen 3,270 valid kicks.

Putting the goalkeeper back in revealed something the aiming test missed. Across 1,084 kicks in 100 shootouts, the keeper touched 288 shots. Of those, 126 still went in. The simulation keeps tracking the ball after a deflection.

:::robot{type="dodgeball"}

## 6. Dodgeball

Catching a ball eliminates the thrower. Both palms have to meet the foam ball, the robot has to face it, and the speed of the ball relative to the robot must stay below 20.65 m/s.

Here the defender catches a sidearm throw travelling at 15.1 m/s. Keep watching after contact. The hands give with the ball as the hips sink back, then draw it in.

:::

### 6.1 Throwing distance

In an earlier version I ran 864 matches to tune seven decisions, including how far to lead a moving target and how far to sidestep. One change was easy to see. The robot aimed to throw from 1.21 m behind the centre line, down from 2.65 m.

After adding air resistance and changing how the robots recover, I tested those same settings again. The trained team won 97 of 100 games against the starting strategy. When I let the other team move just as close to the line, the trained team won 69.

:::robot{type="baseball"}

## 7. Baseball

Watch the front foot plant while the bat is still behind the robot. The hands come down first, then the barrel swings around. The blue line follows the spot on the barrel that hits the ball.

This fastball reaches the bat in 581 milliseconds. The ball leaves at 40.91 m/s, 12° above horizontal. I replayed the same pitch and started the swing **36 milliseconds later**. The robot still made contact, but this time it drove the ball 14° down into the dirt.

:::

## 8. Following instructions

The sports controllers read positions directly from the simulation. In the [language simulator](https://robots.advay.ca/) I wanted to try a different problem. If I say “walk to blue, then bow” and move the blue marker halfway through, can the robot find it again?

### 8.1 One model, four robots

A frozen MiniLM encoder turns the words into numbers. A smaller network reads them alongside a 96 × 96 overhead image and the robot’s pose. It picks a skill, locates the target and chooses a steering action. A planner remembers that the bow comes last.

I trained the network on 18,554 labelled instructions, synthetic scenes, steering examples and 3,280 frames from eight simulated pick-and-place demonstrations. The biped, quadruped, Spot and twin arms share the network. Each has its own controller to turn a decision into movement.

You can [watch the full recordings](/projects/robot#demo), [try the arena](https://robots.advay.ca/arena) or [read the simulation code](https://github.com/advayc/robot). The [replay notes](/robot-motion/credits.txt) list the seeds, sampling rates and model credits.
