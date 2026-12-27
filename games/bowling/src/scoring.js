// BOWLING PRO 3D — Regulation 10-Frame USBC Scoring & Throw Classifier

export function createPlayerScoreState(name, { isAI = false, aiLevel = 'pro', ballIdx = 0 } = {}) {
  return {
    name,
    isAI,
    aiLevel,
    ballIdx,
    frames: Array.from({ length: 10 }, () => ({
      rolls: [], // integers (pins knocked in each roll) or 'G'/'F' tracked numerically + flags
      isSplit: false,
      cumulative: null,
    })),
    strikes: 0,
    spares: 0,
    gutters: 0,
    maxStreak: 0,
    curStreak: 0,
    total: 0,
  };
}

/**
 * Checks whether the remaining standing pins form a split (head pin #1 down AND
 * a gap between standing pins in columns or rows, e.g. 7-10, 4-6, 4-7-10).
 */
export function isSplitFormation(standingIds) {
  if (!standingIds || standingIds.length < 2) return false;
  if (standingIds.includes(1)) return false; // Head pin standing is not a split

  // Map each pin to diagonal column coordinate (-3..+3) for adjacency check
  const colOf = { 7: 0, 4: 1, 2: 2, 8: 2, 5: 3, 3: 4, 9: 4, 6: 5, 10: 6 };
  const cols = standingIds.map((id) => colOf[id]).sort((a, b) => a - b);
  for (let i = 1; i < cols.length; i++) {
    if (cols[i] - cols[i - 1] >= 2) return true;
  }
  return false;
}

export function recomputeScores(player) {
  const flatRolls = [];
  const frameRollStart = [];

  for (let f = 0; f < 10; f++) {
    frameRollStart[f] = flatRolls.length;
    for (const r of player.frames[f].rolls) {
      flatRolls.push(r);
    }
  }

  let running = 0;
  for (let f = 0; f < 10; f++) {
    const fr = player.frames[f];
    const i = frameRollStart[f];
    fr.cumulative = null;

    if (fr.rolls.length === 0) break;

    if (f < 9) {
      if (fr.rolls[0] === 10) {
        // Strike needs next 2 rolls
        if (i + 2 < flatRolls.length) {
          running += 10 + flatRolls[i + 1] + flatRolls[i + 2];
          fr.cumulative = running;
        } else {
          break;
        }
      } else if (fr.rolls.length >= 2) {
        const sum = fr.rolls[0] + fr.rolls[1];
        if (sum === 10) {
          // Spare needs next 1 roll
          if (i + 2 < flatRolls.length) {
            running += 10 + flatRolls[i + 2];
            fr.cumulative = running;
          } else {
            break;
          }
        } else {
          running += sum;
          fr.cumulative = running;
        }
      } else {
        break;
      }
    } else {
      // 10th frame
      const r0 = fr.rolls[0];
      const r1 = fr.rolls[1];
      const r2 = fr.rolls[2];
      const needsThird = r0 === 10 || (r0 !== undefined && r1 !== undefined && r0 + r1 === 10);
      if (needsThird) {
        if (r2 !== undefined) {
          running += r0 + r1 + r2;
          fr.cumulative = running;
        }
      } else if (r1 !== undefined) {
        running += r0 + r1;
        fr.cumulative = running;
      }
    }
  }

  // Compute current known total even mid-frame (live projected tally)
  let live = 0;
  for (let f = 0; f < 10; f++) {
    const fr = player.frames[f];
    if (fr.cumulative !== null) {
      live = fr.cumulative;
    } else if (fr.rolls.length > 0) {
      live += fr.rolls.reduce((a, b) => a + b, 0);
    }
  }
  player.total = live;
}

export function isFrameComplete(player, frameIdx) {
  const rolls = player.frames[frameIdx].rolls;
  if (frameIdx < 9) {
    return rolls.length >= 2 || (rolls.length === 1 && rolls[0] === 10);
  }
  // 10th frame
  if (rolls.length < 2) return false;
  if (rolls.length >= 3) return true;
  const open = rolls[0] !== 10 && rolls[0] + rolls[1] < 10;
  return open;
}

export function recordRollOutcome(player, frameIdx, pinsKnocked, { gutter = false, standingBefore = [], standingAfter = [] } = {}) {
  const fr = player.frames[frameIdx];
  const rollIdx = fr.rolls.length;
  fr.rolls.push(pinsKnocked);

  const isStrike = pinsKnocked === 10 && (rollIdx === 0 || (frameIdx === 9 && (
    (rollIdx === 1 && fr.rolls[0] === 10) ||
    (rollIdx === 2 && (fr.rolls[1] === 10 || fr.rolls[0] + fr.rolls[1] === 10))
  )));

  const isSpare = !isStrike && (
    (rollIdx === 1 && fr.rolls[0] !== 10 && fr.rolls[0] + pinsKnocked === 10) ||
    (frameIdx === 9 && rollIdx === 2 && fr.rolls[0] === 10 && fr.rolls[1] < 10 && fr.rolls[1] + pinsKnocked === 10)
  );

  if (rollIdx === 0 && !isStrike) {
    fr.isSplit = isSplitFormation(standingAfter);
  }

  if (isStrike) {
    player.strikes++;
    player.curStreak++;
    player.maxStreak = Math.max(player.maxStreak, player.curStreak);
  } else {
    player.curStreak = 0;
  }
  if (isSpare) player.spares++;
  if (gutter || (pinsKnocked === 0 && rollIdx === 0)) {
    if (gutter) player.gutters++;
  }

  recomputeScores(player);

  // Determine comedic/celebratory event tag for the Jumbotron & SFX
  let eventType = 'normal';
  if (isStrike) {
    if (player.curStreak >= 4) eventType = 'four_bagger';
    else if (player.curStreak === 3) eventType = 'turkey';
    else if (player.curStreak === 2) eventType = 'double';
    else eventType = 'strike';
  } else if (isSpare) {
    eventType = fr.isSplit ? 'split_convert' : 'spare';
  } else if (gutter) {
    eventType = 'gutter';
  } else if (pinsKnocked === 0) {
    eventType = 'miss';
  } else if (rollIdx === 0 && fr.isSplit) {
    const is710 = standingAfter.length === 2 && standingAfter.includes(7) && standingAfter.includes(10);
    eventType = is710 ? 'split_710' : 'split';
  } else if (pinsKnocked >= 8 && rollIdx === 0) {
    eventType = 'nice_pocket';
  } else if (rollIdx === 0 && pinsKnocked <= 2) {
    eventType = 'weak_hit';
  }

  return {
    pinsKnocked,
    isStrike,
    isSpare,
    gutter,
    split: fr.isSplit,
    streak: player.curStreak,
    eventType,
    frameDone: isFrameComplete(player, frameIdx),
  };
}

export function formatRollSymbol(frame, rollIdx, frameIdx) {
  const val = frame.rolls[rollIdx];
  if (val === undefined) return '';
  if (val === 0) return '-';

  if (frameIdx < 9) {
    if (rollIdx === 0 && val === 10) return 'X';
    if (rollIdx === 1 && frame.rolls[0] + val === 10) return '/';
    return String(val);
  }
  // 10th frame symbols
  if (rollIdx === 0) return val === 10 ? 'X' : String(val);
  if (rollIdx === 1) {
    if (frame.rolls[0] === 10) return val === 10 ? 'X' : String(val);
    return frame.rolls[0] + val === 10 ? '/' : String(val);
  }
  if (rollIdx === 2) {
    const r0 = frame.rolls[0];
    const r1 = frame.rolls[1];
    if (r0 === 10 && r1 < 10) return r1 + val === 10 ? '/' : String(val);
    return val === 10 ? 'X' : String(val);
  }
  return String(val);
}
