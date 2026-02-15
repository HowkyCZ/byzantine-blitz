# Byzantine Blitz — Game Design Document

An idle Hippodrome simulation game. Six chariots race on a track made up of 10 sections, moving through each section via ticks that combine chariot stats, RNG, and AI decision-making.

Visually, it is a 2D space with 6 horizontal lanes stacked vertically. Chariots move within them and each section takes roughly 8–10 ticks at mid-game stats. Only one section is visible at a time — the view transitions when the player's chariot reaches the end of the current section. When all 10 sections are complete, the race is finished and the winner is announced.

---

## Constants

```
SECTION_LENGTH           = 1000      // horizontal units per section
SECTION_COUNT            = 10
LANE_COUNT               = 6
CHARIOT_COUNT            = 6

SAME_LANE_BLOCK_RANGE    = 40       // ±20 — directly behind, speed-capped
LANE_CHANGE_CLEARANCE    = 70       // ±35 — room needed to slot into adjacent lane
ATTACK_RANGE             = 60       // ±30 — close enough to jostle

BASE_DURABILITY          = 150
WEIGHT_DURABILITY_FACTOR = 2

PENALTY_DURATION         = 3        // ticks
PENALTY_HALF_LIFE        = 1        // tick (penalty halves each tick)
```

---

## Chariot Stats

All stats are integers in the range **0–100**, with a starting value of **10** for each. There are 6 primary stats and 1 derived stat.

### Primary Stats

| # | Stat | Role |
|---|------|------|
| 1 | **Speed** | Sets base movement per tick for the section (with random modifier). Also serves as initiative for turn order. |
| 2 | **Maneuver** | Determines the chance of a clean lane change and the severity of the speed penalty on a failed switch. Also tested against oil spill barriers. |
| 3 | **Reflexes** | Sets the vision distance — how far ahead (in units) the chariot can scan for barriers and other chariots. |
| 4 | **Weight** | Slightly reduces base speed but increases durability and resistance to attacks. Provides cross-section momentum (heavier chariots maintain speed more consistently between sections). |
| 5 | **Attack** | Offensive power when initiating a forced lane swap. Determines the chance to shove an opponent and the damage dealt on success. |
| 6 | **Tactics** | AI accuracy. Controls how precisely the chariot can evaluate its options. At 100, the AI sees true probabilities. At lower values, noise is added to perceived chances, leading to suboptimal decisions. |

### Derived Stat

**Durability** — the chariot's hit points. When it reaches 0, the chariot is destroyed and eliminated from the race.

```
max_durability = BASE_DURABILITY + (weight * WEIGHT_DURABILITY_FACTOR)
```

| Weight | Durability |
|--------|-----------|
| 10 (starting) | 170 |
| 33 (mid-game) | 216 |
| 50 | 250 |
| 100 (max tank) | 350 |

---

## Core Formulas

### Section Speed (Movement Per Tick)

Calculated **once** at the start of each section. This is the number of units the chariot moves forward per tick (before penalties).

```
base_move   = 80 + (speed * 1.2) - (weight * 0.3)
random_mod  = round(base_move * uniform(-0.15, 0.15))
section_speed = max(30, base_move + random_mod)
```

| Build | Speed | Weight | base_move | ~Ticks/Section |
|-------|-------|--------|-----------|----------------|
| Starting (all 10) | 10 | 10 | 89 | ~11 |
| Balanced mid-game | 33 | 33 | 110 | ~9 |
| Speed glass cannon | 80 | 10 | 173 | ~6 |
| Heavy tank | 20 | 80 | 80 | ~13 |
| Max speed | 100 | 0 | 200 | ~5 |
| Max weight | 0 | 100 | 50 | ~20 |

### Cross-Section Momentum

When transitioning between sections, heavier chariots retain some of their previous speed if the new roll is lower.

```
if previous_section_speed exists:
    speed_drop = previous_section_speed - new_base_move
    if speed_drop > 0:
        carry = speed_drop * (weight / 250)
        section_speed += carry
```

At weight 100: retains 40% of any speed drop. At weight 10: retains 4%.

### Vision Distance

Determines how far ahead a chariot can scan for barriers and other chariots after moving.

```
own_lane_vision     = 70 + (reflexes * 2)
adjacent_lane_vision = own_lane_vision * (0.40 + tactics * 0.002)
```

| Reflexes | Vision | vs Speed 89 (starting) | vs Speed 173 (fast) | vs Speed 200 (max) |
|----------|--------|------------------------|----------------------|---------------------|
| 10 | 90 | 1.01x — knife's edge | 0.52x — significant blind zone | 0.45x |
| 33 | 136 | 1.53x | 0.79x | 0.68x |
| 50 | 170 | 1.91x | 0.98x | 0.85x |
| 80 | 230 | 2.58x | 1.33x | 1.15x |
| 100 | 270 | 3.03x | 1.56x | 1.35x |

**Design intent:** At starting stats (reflexes 10, speed 10), vision is almost exactly equal to movement — the chariot can just barely see one full move ahead. Any investment in speed without matching reflexes creates a "blind zone" where barriers can appear within the next move but beyond vision range. Specializing in reflexes gives comfortable multi-move lookahead.

The "blind zone" per tick is `max(0, section_speed - own_lane_vision)` units. Barriers at fixed positions within this zone cannot be reacted to.

### Initiative (Turn Order)

Determines the order in which chariots scan and act within a tick. Recalculated every tick.

```
initiative = speed_stat + random_int(-15, 15)
```

Higher initiative acts first. Ties broken randomly. Uses the raw `speed` stat (not section speed) for consistency.

---

## Chariot Effective Ranges

A chariot occupies a single unit position on the track, but interactions use different effective ranges to determine proximity. Two chariots are considered "within range" when the absolute difference between their positions is less than or equal to the range value.

```
overlap(a, b, range) = abs(a.position - b.position) <= range
```

| Interaction | Range | Description |
|-------------|-------|-------------|
| Same-lane blocking | 40 (±20) | Directly behind another chariot in the same lane. Your speed is capped by theirs. Tight range — you're drafting. |
| Lane change clearance | 70 (±35) | Checking if there's room to switch into an adjacent lane. Wider because the lane change itself covers some forward distance. |
| Attack | 60 (±30) | Close enough to initiate a forced lane swap. Must be in an adjacent lane and within this range. |

### Natural Spread Within a Section

At starting stats (speeds ~76–102 due to ±15% random), chariots spread out over the course of a section:

- **Tick 1–3:** Dense cluster, most chariots overlap in all ranges. High interaction.
- **Tick 4–6:** Starting to separate. Same-lane blocking for close pairs. Lane changes and attacks still possible for nearby chariots.
- **Tick 7–10:** Thinning out. Only chariots with very similar speeds are still interacting.

Chariots with very different speeds end up in different sections entirely, so chariots sharing a section naturally have similar speeds — this bounds the within-section spread.

---

## The Tick Loop

Each tick follows this sequence:

```
1. MOVE        — All chariots move simultaneously (position += effective_speed)
2. DECAY       — Tick down all active speed penalties (remove expired ones)
3. INITIATIVE  — Sort chariots by initiative (speed_stat + random(-15, 15))
4. For each chariot in initiative order:
   a. SCAN    — Check own lane + adjacent lanes within vision range
   b. EVALUATE — Use Tactics-influenced AI to assess options
   c. ACT     — Execute chosen action (nothing / lane change / attack)
   d. RESOLVE — Apply results immediately (next chariot sees updated state)
```

### Step 1: Movement

```
total_penalty = sum of all active penalties (with half-life decay applied)
total_penalty = min(total_penalty, 1.0)     // cap at 100%
effective_speed = section_speed * (1.0 - total_penalty)
position += effective_speed
```

If `position >= SECTION_LENGTH`, the chariot transitions to the next section (see [Section Transitions](#section-transitions)).

### Step 2: Penalty Decay

Each active penalty has a `remaining_ticks` counter:
- At `remaining_ticks == 3`: full penalty amount applies.
- At `remaining_ticks == 2`: half the penalty amount applies.
- At `remaining_ticks == 1`: quarter the penalty amount applies.
- At `remaining_ticks == 0`: penalty is removed.

Decrement all `remaining_ticks` by 1 at the start of each tick.

### Step 3: Initiative

```
initiative = speed_stat + random_int(-15, 15)
// Sort descending — highest initiative acts first
// Break ties randomly
```

### Step 4: Scan → Evaluate → Act → Resolve

Each chariot, in initiative order, performs a full scan-evaluate-act cycle. The state is updated immediately after each chariot acts, so subsequent chariots see the results of earlier actions.

---

## Universal Ability Check

All checks (except attacks) use the same core mechanic. A single roll determines both success and severity of failure.

```
roll = random_int(1, 100)

if roll <= relevant_stat:
    PASS — no penalty

else:
    severity = (roll - relevant_stat) / (100 - relevant_stat)    // 0.0 → 1.0
    // severity determines how bad the failure is
    // higher severity = worse outcome
    // penalty specifics depend on the check type (see below)
```

At stat 10: 10% chance to pass. Failures uniformly distributed across severity 0–1.
At stat 50: 50% chance to pass. Same severity distribution on failures.
At stat 100: always passes.

**Key property for AI:** The stat value directly equals the pass percentage. A Tactics-100 AI knows this exactly. Lower Tactics adds noise to the perceived probability.

---

## Barriers

3 types of barriers placed at random positions within a section. Each barrier occupies a specific horizontal unit in a specific lane. A section contains **4–14 barrier instances** total, distributed randomly across lanes and positions. Barriers are not placed in the first 15% of section 0 (clean start), or the first 50 units of other sections. Barriers in the same lane are at least 50 units apart to prevent overlap.

A chariot encounters a barrier when its position passes through the barrier's unit.

### Crate

Tests **Weight**. On fail: significant speed penalty.

```
if FAIL:
    speed_penalty = 60% * (0.5 + severity)      // 30%–90%
    apply_penalty(speed_penalty, duration=3)
```

### Oil Spill

Tests **Maneuver**. On fail: small speed penalty + chance of forced random lane change.

```
if FAIL:
    speed_penalty = 20% * (0.5 + severity)       // 10%–30%
    apply_penalty(speed_penalty, duration=3)

    lane_change_chance = severity * 0.50          // 0%–50%
    if random() < lane_change_chance:
        force_random_adjacent_lane_change()
```

### Spikes

Tests **Reflexes**. On fail: small speed penalty + damage.

```
if FAIL:
    speed_penalty = 15% * (0.5 + severity)       // 7.5%–22.5%
    apply_penalty(speed_penalty, duration=3)

    damage = 8 + (severity * 18)                  // 8–26 damage
    apply_damage(damage)
```

---

## Lane Changes

A chariot may attempt to switch to an adjacent lane. The target lane must have clearance (no chariot within `LANE_CHANGE_CLEARANCE` range).

Tests **Maneuver**. Unlike barriers, lane changes have a **third outcome** — the switch can fail entirely at high severity.

```
roll = random_int(1, 100)

if roll <= maneuver:
    // CLEAN — switch lanes, no penalty

else:
    severity = (roll - maneuver) / (100 - maneuver)

    if severity > 0.85:
        // BOTCHED — stay in current lane + speed penalty
        speed_penalty = 15% * (0.5 + severity)
        apply_penalty(speed_penalty, duration=3)
    else:
        // SLOPPY — switch lanes + speed penalty
        switch_lane()
        speed_penalty = 15% * (0.5 + severity)
        apply_penalty(speed_penalty, duration=3)
```

### Lane Change Outcome Distribution

| Maneuver | Clean (no penalty) | Sloppy (switch + penalty) | Botched (stay + penalty) |
|----------|---------------------|---------------------------|--------------------------|
| 10 | 10.0% | 76.5% | 13.5% |
| 30 | 30.0% | 59.5% | 10.5% |
| 50 | 50.0% | 42.5% | 7.5% |
| 70 | 70.0% | 25.5% | 4.5% |
| 90 | 90.0% | 8.5% | 1.5% |

**Design intent:** Most lane changes cost something (speed penalty). Clean execution requires high Maneuver. Complete failure is rare but possible — a low-Maneuver chariot cannot reliably dodge barriers by lane switching, which creates a meaningful decision point for the AI.

**Contrast with Oil Spill:** Oil spill forces an *unwanted* lane change (loss of control). Lane change botch prevents a *wanted* lane change (failed execution). Same stat, opposite failure modes.

---

## Attacks (Forced Lane Swap)

A chariot may attempt to shove an adjacent chariot out of its lane, swapping their positions. The attacker must be within `ATTACK_RANGE` of the target and in an adjacent lane.

Uses a **contested check** — attacker's Attack stat vs. defender's Weight stat, with a slight built-in advantage for the attacker.

```
roll = random_int(1, 100)
threshold = 45 + (defender_weight - attacker_attack) * 0.5
attacker_wins = (roll > threshold)
margin = abs(roll - threshold) / 100        // 0.0 → ~1.0
```

### Attack Probability

| Attacker ATK | Defender WGT | Threshold | Attacker Win % |
|-------------|-------------|-----------|----------------|
| 50 | 50 | 45 | 55% |
| 80 | 20 | 15 | 85% |
| 20 | 80 | 75 | 25% |
| 10 | 10 | 45 | 55% |
| 100 | 0 | -5 | ~100% |
| 0 | 100 | 95 | 5% |

The base threshold of 45 (rather than 50) provides the attacker's inherent slight advantage.

### Attack Outcomes

**If attacker wins:**
```
swap_lanes(attacker, defender)
defender_speed_penalty = 20% * (0.5 + margin)       // 10%–30%
defender_damage = 20 * (0.5 + margin)                // 10–30
apply_penalty(defender, defender_speed_penalty, duration=3)
apply_damage(defender, defender_damage)
```

**If defender wins:**
```
// No swap — attacker stays in their lane
attacker_speed_penalty = 35% * (0.5 + margin)       // 17%–52%
attacker_damage = 12 * (0.5 + margin)                 // 6–18
apply_penalty(attacker, attacker_speed_penalty, duration=3)
apply_damage(attacker, attacker_damage)
```

**Design intent:** Failed attacks are punished more harshly than successful ones (35% base vs 20% base speed penalty). Attacking is a calculated risk, not a free action.

---

## Same-Lane Blocking

If two chariots are in the same lane and within `SAME_LANE_BLOCK_RANGE`, the trailing chariot's effective speed is capped by the leading chariot's effective speed.

```
for each chariot (behind) in same lane:
    leader = chariot directly ahead within SAME_LANE_BLOCK_RANGE
    if leader exists:
        behind.effective_speed = min(behind.effective_speed, leader.effective_speed)
```

When blocked, the trailing chariot's AI should evaluate whether to change lanes or attempt an attack to clear the lane (though attacks target adjacent lanes — the blocked chariot would need to switch lanes first, or could potentially attack a chariot in an adjacent lane to open up a switch target).

---

## Speed Penalties

All speed penalties follow the same decay pattern:

- **Tick 1 (applied):** Full penalty percentage reduces `effective_speed`.
- **Tick 2:** Half the penalty percentage applies.
- **Tick 3:** Penalty expires and is removed.

Multiple penalties **stack additively**, capped at 100% total reduction (full stop).

```
total_penalty_factor = 0

for each active_penalty in chariot.penalties:
    if penalty.remaining_ticks >= 1:
        factor = 0.5 ** (PENALTY_DURATION - penalty.remaining_ticks)
        total_penalty_factor += penalty.amount * factor

total_penalty_factor = min(total_penalty_factor, 1.0)
effective_speed = section_speed * (1.0 - total_penalty_factor)
```

### Penalty Tiers (Reference)

| Source | Base Penalty | Actual Range (with severity) |
|--------|-------------|------------------------------|
| Crate fail | 60% | 30%–90% |
| Oil spill fail | 20% | 10%–30% |
| Spikes fail | 15% | 7.5%–22.5% |
| Lane change fail | 15% | 7.5%–22.5% |
| Attack win (defender) | 20% | 10%–30% |
| Attack lose (attacker) | 35% | 17.5%–52.5% |

---

## Section Transitions

When a chariot's position reaches or exceeds `SECTION_LENGTH` (1000), it transitions to the next section.

### Transition Rules

1. **Individual timing.** Each chariot transitions independently. A fast chariot may enter section 5 while a slow chariot is still in section 3.
2. **Speed recalculation.** A new `section_speed` is rolled for the chariot entering the new section, including the cross-section momentum bonus for heavy chariots.
3. **Position carryover.** Any "overflow" units beyond the section boundary carry over as the starting position in the next section: `new_position = old_position - SECTION_LENGTH`.
4. **Penalty carryover.** Active speed penalties carry over across section boundaries with their remaining duration intact.
5. **Durability carryover.** Damage persists across sections. No healing between sections (unless added as a future mechanic).

### View Transition (Visual)

The camera follows the player's chariot. When the player chariot completes a section:
- The view transitions to the next section.
- Chariots that arrived earlier are already moving ahead in the new section.
- Chariots that haven't arrived yet will appear from the left edge as they complete the previous section.

### Race End

When a chariot's position in **section 10** reaches or exceeds `SECTION_LENGTH`, that chariot has finished the race. Continue the simulation until all surviving chariots finish (or are destroyed). Final placements are determined by finish order.

---

## AI Decision Making

Each tick, during the Scan → Evaluate → Act phase, the chariot's AI evaluates every available action and picks the one with the **lowest expected cost** — measured in units of forward progress lost over the next ~3 ticks. This single currency unifies speed penalties, damage risk, blocking, lane uncertainty, and the strategic value of slowing opponents into one comparable number.

The **Tactics** stat controls how accurately the chariot perceives its own probabilities. At Tactics 100, the AI sees exact values. At lower Tactics, noise is injected into perceived stats, leading to miscalculations and suboptimal choices.

### Decision Constants

```
AGGRESSION_FACTOR    = 0.25    // value of slowing 1 opponent relative to own progress
FASTER_OPPONENT_AGGRESSION_BOOST = 1.5  // when target is faster, multiply strategic benefit
INERTIA_BONUS        = 3       // units — bias toward "do nothing" to prevent jitter
BARRIER_DENSITY      = 0.0013  // ~1.3 barriers per lane per 1000 units (for uncertainty)
PENALTY_EFFECT_MULT  = 1.75    // a penalty of X% costs X * 1.75 * section_speed over its lifetime (3 ticks)
```

---

### Phase 0: Tactics Noise (Perception Filter)

Before any evaluation, the AI's view of the world is filtered through Tactics. Noise is applied to **stat-derived probabilities**, not to spatial information (barrier and chariot positions come from Reflexes/vision, not Tactics).

**What gets noise:**
- Own check pass rates (maneuver chance, weight chance, reflexes chance)
- Opponent stat estimates (primarily Weight for attack evaluation)
- Barrier check pass rates

**What stays clean:**
- Barrier positions and types (determined by vision/Reflexes)
- Chariot positions and lanes (observable)
- Own current state (HP, speed, penalties, position)

**Noise formula:**

```
noise_sd = (100 - tactics) * 0.5

perceived_stat = actual_stat + round(random_normal(0, noise_sd))
perceived_stat = clamp(perceived_stat, 0, 100)
```

| Tactics | noise_sd | Typical error on a stat estimate |
|---------|----------|----------------------------------|
| 10 | 45 | ±30–45 points — nearly random guessing |
| 30 | 35 | ±23–35 points — wildly inaccurate |
| 50 | 25 | ±17–25 points — rough ballpark |
| 70 | 15 | ±10–15 points — reasonably accurate |
| 90 | 5 | ±3–5 points — very precise |
| 100 | 0 | exact — perfect information |

**Consistency rule:** Noise is rolled **once per tick** for each perceived stat. The AI commits to its (possibly wrong) perception for the entire evaluation phase of that tick. It does not re-roll noise for each action's scoring — its errors are internally consistent within a tick.

**Example:** A chariot with actual maneuver 10 and Tactics 20 might perceive its maneuver as 52 this tick. It then confidently attempts a lane change (thinking 52% clean switch) and botches it. Next tick, it might perceive maneuver as 8 and avoid switching. This inconsistency over time is what makes low-Tactics chariots erratic.

---

### Phase 1: Scan and Build Situation Model

After moving, the chariot scans and builds a structured view of its surroundings.

```
scan_result = {
    own_lane: {
        barriers: [(type, distance) within own_lane_vision],
        blocker: chariot ahead within SAME_LANE_BLOCK_RANGE or null,
    },
    left_lane: {    // null if chariot is in lane 1
        free: bool — no chariot within LANE_CHANGE_CLEARANCE,
        barriers: [(type, distance) within adjacent_lane_vision],
        attackable: chariot within ATTACK_RANGE or null,
    },
    right_lane: {   // null if chariot is in lane 6
        free: bool — no chariot within LANE_CHANGE_CLEARANCE,
        barriers: [(type, distance) within adjacent_lane_vision],
        attackable: chariot within ATTACK_RANGE or null,
    },
}
```

The AI also knows: its own (perceived) stats, current `section_speed`, active penalties, current durability, and position.

---

### Phase 2: Compute Lane Threats

For each visible lane, compute the **expected cost** of being in that lane for the immediate future. This is the sum of expected barrier costs, weighted by urgency, plus any blocking cost.

#### Barrier Expected Cost

Each barrier that the chariot will pass through on its next move has an expected cost based on the relevant (perceived) stat:

```
barrier_cost(type, perceived_stat, section_speed):
    fail_chance = (100 - perceived_stat) / 100
    // On fail: penalty = base_penalty * (0.5 + severity)
    // E[severity | fail] = 0.5, so E[0.5 + severity | fail] = 1.0
    // Penalty lifetime cost = penalty% * PENALTY_EFFECT_MULT * section_speed

    if type == CRATE:
        // Tests Weight — significant speed penalty
        penalty_cost = fail_chance * 0.60 * PENALTY_EFFECT_MULT * section_speed
        return penalty_cost

    if type == OIL:
        // Tests Maneuver — small speed penalty + chance of forced lane change
        penalty_cost = fail_chance * 0.20 * PENALTY_EFFECT_MULT * section_speed
        // Forced lane change: E[chance | fail] = E[severity] * 0.50 = 0.25
        // Forced lane change cost ≈ average lane threat of a random adjacent lane
        forced_lc_cost = fail_chance * 0.25 * average_adjacent_lane_threat
        return penalty_cost + forced_lc_cost

    if type == SPIKES:
        // Tests Reflexes — small speed penalty + damage
        penalty_cost = fail_chance * 0.15 * PENALTY_EFFECT_MULT * section_speed
        // E[damage | fail] = 8 + E[severity] * 18 = 8 + 9 = 17
        damage_cost = fail_chance * 17 * DAMAGE_WEIGHT
        return penalty_cost + damage_cost
```

#### Damage Weight (Durability-Aware)

Damage matters more when the chariot is already hurt. The conversion factor from damage points to "equivalent units lost" scales with how injured the chariot is:

```
DAMAGE_WEIGHT = 1.0 + 3.0 * (1.0 - current_durability / max_durability)
```

| Current HP % | DAMAGE_WEIGHT | Meaning |
|-------------|---------------|---------|
| 100% (full) | 1.0 | 1 damage ≈ 1 unit — low concern |
| 75% | 1.75 | 1 damage ≈ 1.75 units — moderate concern |
| 50% | 2.5 | 1 damage ≈ 2.5 units — cautious |
| 25% | 4.0 | 1 damage ≈ 4 units — very cautious, avoids fights and spikes |

This makes injured chariots naturally more conservative — they dodge spikes more aggressively and avoid picking fights, which feels right.

#### Threat Discount for Distant Barriers

Barriers further away are less urgent because the chariot can still react on future ticks:

```
distance_in_moves = barrier_distance / section_speed

if distance_in_moves <= 1.0:
    discount = 1.0      // IMMEDIATE — will hit this barrier next move
elif distance_in_moves <= 2.0:
    discount = 0.3      // NEAR — can still react next tick
else:
    discount = 0.1      // FAR — barely relevant, just background awareness
```

The steep drop-off (1.0 → 0.3) ensures the AI strongly prioritizes immediate threats while lightly factoring in what it can see further ahead. A barrier 2 moves away contributes 30% of its cost to the lane threat — enough to influence a close decision, but not enough to trigger a risky lane change on its own.

#### Blocking Cost

If a slower chariot is directly ahead in the same lane within `SAME_LANE_BLOCK_RANGE`:

```
speed_diff = max(0, section_speed - blocker_effective_speed)
blocking_cost = speed_diff * 2      // assume ~2 ticks stuck behind them
```

This is a conservative estimate. The actual blocking duration depends on whether the blocker accelerates or the AI switches lanes — but 2 ticks is a reasonable planning horizon.

#### Total Lane Threat

```
lane_threat(lane) = sum of (discounted barrier_cost) for each barrier in that lane
                  + blocking_cost                    // own lane only
```

---

### Phase 3: Score Each Action

There are at most 5 possible actions per tick. The AI computes the expected total cost for each and picks the lowest.

#### DO NOTHING

The chariot continues forward in its current lane.

```
cost_nothing = own_lane_threat - INERTIA_BONUS
```

The `INERTIA_BONUS` (3 units) biases the AI slightly toward inaction when alternatives are only marginally better. This prevents jittery behavior — the AI won't switch lanes to save 2 expected units when doing nothing is almost as good. It makes lane changes and attacks feel deliberate.

#### SWITCH LANE (Left or Right)

The chariot attempts a free lane change. Requires the target lane to be free (no chariot within `LANE_CHANGE_CLEARANCE`). If the target lane is not free, this action is unavailable.

The three outcomes (clean / sloppy / botch) each produce different costs:

```
P_clean  = perceived_maneuver / 100
P_sloppy = (1 - P_clean) * 0.85
P_botch  = (1 - P_clean) * 0.15

// Expected penalty cost for each outcome
// Sloppy: E[severity | sloppy] = 0.425 → penalty = 15% * (0.5 + 0.425) = 13.9%
// Botch: E[severity | botch] = 0.925 → penalty = 15% * (0.5 + 0.925) = 21.4%
sloppy_penalty_cost = 0.139 * PENALTY_EFFECT_MULT * section_speed
botch_penalty_cost  = 0.214 * PENALTY_EFFECT_MULT * section_speed

cost_switch = P_clean  * target_lane_threat
            + P_sloppy * (sloppy_penalty_cost + target_lane_threat)
            + P_botch  * (botch_penalty_cost + own_lane_threat)
            + uncertainty_cost
```

**Key insight:** On a botch, the chariot is *still in its own lane*, so it faces `own_lane_threat` on top of the botch penalty. This double punishment is what makes botches costly and gives low-Maneuver chariots a real reason to think twice before switching.

**Uncertainty cost** accounts for barriers in the target lane that are beyond `adjacent_lane_vision` but within `section_speed` — the blind spot:

```
unseen_distance = max(0, section_speed - adjacent_lane_vision)
uncertainty_cost = unseen_distance * BARRIER_DENSITY * average_barrier_cost
```

This is small but non-zero. It makes the AI prefer switching into a lane it can see further into (higher `adjacent_lane_vision`), and it gives Tactics an indirect benefit — higher Tactics increases `adjacent_lane_vision` via the formula `own_lane_vision * (0.40 + tactics * 0.002)`, which reduces uncertainty.

#### ATTACK (Left or Right)

The chariot attempts to shove an adjacent chariot out of its lane, swapping positions. Requires a target within `ATTACK_RANGE` in the adjacent lane. If no target exists, this action is unavailable.

```
// Compute win probability using perceived stats
perceived_threshold = 45 + (perceived_defender_weight - attacker_attack) * 0.5
P_win  = clamp((100 - perceived_threshold) / 100, 0.05, 0.95)
P_lose = 1 - P_win

// Cost if attacker LOSES
// E[margin | lose] ≈ 0.5 (rough average)
// penalty = 35% * (0.5 + 0.5) = 35%, damage = 12 * (0.5 + 0.5) = 12
lose_penalty_cost = 0.35 * PENALTY_EFFECT_MULT * section_speed
lose_damage_cost  = 12 * DAMAGE_WEIGHT

// Cost if attacker WINS
// Attacker swaps into the target lane → now faces target lane threats
// Defender gets penalty + damage (strategic benefit to attacker)
// E[defender penalty units] = 20% * 1.5 * opponent_section_speed
// E[defender damage] = 20 (average)
opponent_penalty_units = 0.20 * PENALTY_EFFECT_MULT * opponent_section_speed
opponent_damage_units  = 20 * 1.0   // we value opponent damage at flat rate, not our DAMAGE_WEIGHT
strategic_benefit = (opponent_penalty_units + opponent_damage_units) * AGGRESSION_FACTOR
if get_effective_speed(target) > get_effective_speed(self):
    strategic_benefit *= FASTER_OPPONENT_AGGRESSION_BOOST  // competitive attack

cost_attack = P_win  * (target_lane_threat - strategic_benefit)
            + P_lose * (own_lane_threat + lose_penalty_cost + lose_damage_cost)
            + uncertainty_cost
```

**The AGGRESSION_FACTOR (0.25)** controls how much the AI values hurting opponents versus its own forward progress. At 0.25, slowing down one of five competitors is worth about 25% of the face value in units. This means:

**When attacks are clearly worth it:**

1. **The chariot needs the opponent's lane.** A crate ahead makes `own_lane_threat` ~60+ units while `target_lane_threat` is ~0. The lane swap alone justifies the attack risk, even before counting strategic benefit.

2. **Competitive attack: the opponent is faster.** When the target has higher effective speed, `strategic_benefit` is multiplied by `FASTER_OPPONENT_AGGRESSION_BOOST` (1.5). Hurting a faster competitor improves your relative position, so the AI is more willing to attack even when it doesn't need the lane swap. Tactics affects perceived win chance (via noise on defender weight), so high-Tactics chariots make this call more accurately.

3. **Overwhelming stat advantage.** At 85%+ win rate, the expected self-cost from losing is low enough that the strategic benefit tips the balance.

4. **Both lanes blocked, must fight through.** If both adjacent lanes are occupied and the own lane has a barrier, the attack might be the only option better than eating the barrier.

**When attacks are NOT worth it (at AGGRESSION_FACTOR = 0.25):**

At equal stats (attack 50 vs weight 50, section_speed 110):
- E[self-cost if lose] = 0.45 × (57.75 + 12) ≈ 31 units
- E[strategic benefit if win] = 0.55 × (33 + 20) × 0.25 ≈ 7 units
- Net: ~23 units **worse than doing nothing** (assuming equal lane threats)

At moderate advantage (attack 70 vs weight 30, section_speed 110):
- E[self-cost if lose] = 0.25 × 66 ≈ 17 units
- E[strategic benefit if win] = 0.75 × 53 × 0.25 ≈ 10 units
- Net: ~8 units worse — still not great purely for strategy, but if the lane swap helps too, it becomes positive

This means **opportunistic attacks only make sense with significant stat advantages or genuine lane need**, which prevents mindless brawling and makes attack-focused builds feel like a deliberate strategy rather than the default behavior.

---

### Phase 4: Compare and Choose

```
costs = {
    DO_NOTHING:   cost_nothing,
    SWITCH_LEFT:  cost_switch_left,      // if target lane exists and is free
    SWITCH_RIGHT: cost_switch_right,     // if target lane exists and is free
    ATTACK_LEFT:  cost_attack_left,      // if target exists in range
    ATTACK_RIGHT: cost_attack_right,     // if target exists in range
}

// Only include actions that are available this tick
// Pick the action with the LOWEST expected cost
chosen_action = argmin(costs)
```

#### Choosing Between Two Adjacent Lanes

When a chariot is in a middle lane (2–5) with a barrier ahead, both adjacent lanes might be available. The scoring system handles this naturally — no special "compare two lanes" logic is needed.

Each direction gets its own score based on:
- Visible barriers in the target lane (and their types)
- Whether an attackable chariot is there instead
- The uncertainty cost (which may differ if adjacent vision sees further into one lane)
- Whether a chariot is blocking in one direction

The AI simply picks whichever direction scores lower. A high-Tactics chariot will make this comparison accurately; a low-Tactics chariot might misjudge barrier pass rates and pick the worse lane.

**Example decision:** Chariot in lane 3 sees a crate 80 units ahead. Lane 2 has an oil spill 60 units ahead. Lane 4 is clear as far as it can see.
- DO NOTHING: cost = crate threat (~60 units at low weight)
- SWITCH LEFT (lane 2): cost = lane change penalty risk + oil spill threat + uncertainty
- SWITCH RIGHT (lane 4): cost = lane change penalty risk + 0 barrier threat + uncertainty
- The AI picks SWITCH RIGHT — clear lane beats oil spill lane, both beat the crate.

**Example with attack option:** Chariot in lane 3 sees a crate ahead. Lane 2 is clear. Lane 4 has a chariot within attack range.
- SWITCH LEFT (lane 2): cost = lane change penalty + lane 2 threats + uncertainty
- SWITCH RIGHT (lane 4): unavailable — lane is occupied
- ATTACK RIGHT (lane 4): cost = attack risk + lane 4 threats (if won) + strategic benefit
- The AI compares: is the clean lane switch cheaper than the risky attack? If their attack stat is high and the opponent's weight is low, the attack might win. Otherwise, the safe switch is preferred.

#### Positional Lane Value (Tiebreaker)

When scores are close, an optional tiebreaker favors center lanes, which have two adjacent lanes for future flexibility (edge lanes have only one):

```
lane_positional_value = -abs(target_lane - 3.5) * 0.5
// Lane 3 or 4: 0 bonus. Lane 2 or 5: -0.5. Lane 1 or 6: -1.0

cost_switch -= lane_positional_value   // subtract because lower cost = better
```

This is a subtle effect (0.5–1.0 units) that only matters when other factors are nearly equal. Over the course of a race, high-Tactics chariots will drift toward center lanes, giving them more options in tight situations.

**Tactics gating:** This positional awareness could be limited to chariots with Tactics above a threshold (e.g., 40+). Low-Tactics chariots don't think about future lane flexibility — they only react to immediate threats.

---

### Multi-Step Reasoning (Why It's Not Needed)

The AI does **not** plan multiple ticks ahead. This is intentional, not a limitation:

1. **Vision already handles lookahead.** Barriers 2–3 moves away are visible now. The threat discount (1.0 / 0.3 / 0.1) means they contribute to the current decision proportionally to their urgency.

2. **RNG makes multi-step planning unreliable.** Other chariots act, barriers are hit or dodged, penalties decay — the state changes too much between ticks for a multi-step plan to be meaningful.

3. **One-step evaluation with discounted future threats produces natural multi-step behavior.** A chariot that sees a barrier 2 moves ahead in its own lane and a clear adjacent lane will *lightly* prefer switching now (because the barrier adds 0.3× its cost to the own-lane threat). If it doesn't switch this tick, next tick the barrier is 1 move away and the discount jumps to 1.0×, making the switch much more urgent. This produces sensible "early dodge" behavior without explicit planning.

---

### AI Behavior by Tactics Level

| Tactics | Perception | Behavior |
|---------|-----------|----------|
| 0–20 | Nearly random stat estimates | Makes frequent mistakes. Attacks when it shouldn't. Ignores good lane changes. Walks into barriers it "thinks" it can handle. Entertaining and chaotic. |
| 20–40 | ±25–35 point errors | Gets the right idea sometimes. Knows to dodge bad barriers but misjudges pass rates. Occasionally picks the worse of two lanes. |
| 40–60 | ±15–25 point errors | Solid but inconsistent. Makes the right call most of the time. Sometimes overestimates attack chances or underestimates lane change costs. |
| 60–80 | ±10–15 point errors | Reliably good decisions. Rarely attacks without advantage. Consistently picks the better lane. Starts factoring in lane positioning. |
| 80–100 | ±0–5 point errors | Near-perfect play. Always picks the optimal action given available information. Only "mistakes" come from genuine uncertainty (unseen barriers, RNG outcomes). |

---

### Calibration Parameters (Summary)

These parameters control AI behavior and should be tuned through simulation:

| Parameter | Default | Effect |
|-----------|---------|--------|
| `AGGRESSION_FACTOR` | 0.25 | How much the AI values slowing opponents. Higher = more attacks. |
| `FASTER_OPPONENT_AGGRESSION_BOOST` | 1.5 | When target is faster, multiply strategic benefit. Enables competitive attacks. |
| `INERTIA_BONUS` | 3 | Bias toward "do nothing." Higher = fewer marginal lane changes. |
| `DAMAGE_WEIGHT` base | 1.0 | Base conversion of damage to units. Higher = more damage-averse. |
| `DAMAGE_WEIGHT` HP scaling | 3.0 | How much more damage matters at low HP. Higher = more cautious when hurt. |
| `BARRIER_DENSITY` | 0.0013 | Assumed barrier density for uncertainty. Affects willingness to switch into unseen lanes. |
| `PENALTY_EFFECT_MULT` | 1.75 | Lifetime cost of a 3-tick penalty. Fixed by the penalty decay math. |
| Threat discount (2 moves) | 0.3 | How much distant barriers matter. Lower = more reactive, higher = more proactive. |
| Threat discount (3+ moves) | 0.1 | Very distant barriers. Mostly irrelevant. |
| Positional value weight | 0.5 | How much center lanes are preferred. Subtle tiebreaker. |
| Tactics noise K | 0.5 | Noise per point of missing Tactics. Higher = dumber low-Tactics chariots. |
| Tactics positional threshold | 40 | Minimum Tactics to consider lane positioning value. |

---

## Build Archetypes (Reference)

These illustrate how different stat distributions play out under the formulas above. Assumes ~200 total stat points (late mid-game).

### Glass Cannon (Speed 80, Reflexes 10, Maneuver 30, Weight 10, Attack 30, Tactics 40)
- **Section speed:** ~173 units/tick (~6 ticks/section)
- **Vision:** 90 units (0.52x speed — large blind zone)
- **Durability:** 170 (fragile)
- **Lane change:** 30% clean, 59.5% sloppy, 10.5% botch
- **Play style:** Blazing fast but constantly running into barriers it can't see. Relies on raw speed to overcome penalties. High risk of destruction.

### Tank (Speed 20, Reflexes 20, Maneuver 20, Weight 80, Attack 20, Tactics 40)
- **Section speed:** ~80 units/tick (~13 ticks/section)
- **Vision:** 110 units (1.38x speed — comfortable)
- **Durability:** 310 (very tough)
- **Lane change:** 20% clean, 68% sloppy, 12% botch
- **Play style:** Slow and steady. Sees barriers in time but poor at dodging them. Absorbs damage that would destroy lighter chariots. Hard to shove out of a lane.

### Tactician (Speed 30, Reflexes 40, Maneuver 40, Weight 10, Attack 10, Tactics 70)
- **Section speed:** ~113 units/tick (~9 ticks/section)
- **Vision:** 150 units (1.33x speed — solid)
- **Durability:** 170 (fragile)
- **Lane change:** 40% clean, 51% sloppy, 9% botch
- **Play style:** Makes consistently good decisions. Sees barriers early, dodges them reasonably well. Fragile and weak in combat but avoids fights through superior positioning.

### Brawler (Speed 30, Reflexes 10, Maneuver 20, Weight 40, Attack 70, Tactics 30)
- **Section speed:** ~104 units/tick (~10 ticks/section)
- **Vision:** 90 units (0.87x speed — slight blind zone)
- **Durability:** 230 (sturdy)
- **Lane change:** 20% clean, 68% sloppy, 12% botch
- **Play style:** Seeks out opponents to shove around. Strong in combat (attack 70 vs typical weight gives ~70-85% win rate). Takes hits but can absorb them. Poor at lane changes — prefers to bully its way through.
