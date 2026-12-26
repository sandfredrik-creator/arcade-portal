// ISO BILLIARDS 3D — Official 8-Ball Pool Rules Engine

import { BALL_SPECS } from './constants.js';

export function getBallGroup(ballId) {
  if (ballId === 0) return 'cue';
  if (ballId === 8) return 'eight';
  if (ballId >= 1 && ballId <= 7) return 'solids';
  if (ballId >= 9 && ballId <= 15) return 'stripes';
  return 'unknown';
}

export class EightBallRules {
  constructor(mode = 'ai') {
    this.mode = mode; // 'ai' (1P vs AI) or '2p' (2P Hotseat)
    this.resetMatch(mode);
  }

  resetMatch(mode = this.mode) {
    this.mode = mode;
    this.currentPlayer = 0; // 0 = Player 1, 1 = Player 2 or AI
    this.playerNames = mode === '2p' ? ['PLAYER 1', 'PLAYER 2'] : ['PLAYER 1', 'HOUSE AI'];
    this.groups = [null, null]; // null = open table; 'solids' | 'stripes'
    this.isBreakShot = true;
    this.ballInHand = false;
    this.behindHeadString = false;
    this.turnCount = 0;
    this.winner = null; // 0 or 1
    this.winReason = '';
    this.lastSummary = 'BREAK SHOT — STRIKE THE RACK';
    this.lastEventType = 'info'; // 'info' | 'foul' | 'good' | 'win'
    this.pocketedByGroup = { solids: [], stripes: [], eight: false };
    this.streak = [0, 0];
    this.score = [0, 0]; // Career/match points for arcade high-score board
  }

  isAiTurn() {
    return this.mode === 'ai' && this.currentPlayer === 1 && this.winner === null;
  }

  getPlayerGroup(playerIdx = this.currentPlayer) {
    return this.groups[playerIdx];
  }

  // List of legal target ball IDs that the current player may hit first
  getLegalTargetIds(balls) {
    const active = balls.filter((b) => b.id !== 0 && !b.pocketed && !b.dropping);
    if (this.isBreakShot) {
      return active.map((b) => b.id);
    }
    const myGroup = this.groups[this.currentPlayer];
    if (!myGroup) {
      // Open table: any non-8 ball is legal first contact
      return active.filter((b) => b.id !== 8).map((b) => b.id);
    }
    const mine = active.filter((b) => b.group === myGroup);
    if (mine.length > 0) {
      return mine.map((b) => b.id);
    }
    // All of player's group cleared -> shooting for the 8-ball!
    return active.filter((b) => b.id === 8).map((b) => b.id);
  }

  isShootingForEight(balls, playerIdx = this.currentPlayer) {
    const g = this.groups[playerIdx];
    if (!g) return false;
    const remaining = balls.filter((b) => b.group === g && !b.pocketed && !b.dropping);
    return remaining.length === 0;
  }

  getRemainingCount(balls, group) {
    if (!group) return 7;
    return balls.filter((b) => b.group === group && !b.pocketed && !b.dropping).length;
  }

  // Evaluate completed shot once all balls come to rest
  evaluateShot(shotEvents, balls) {
    const shooter = this.currentPlayer;
    const opp = 1 - shooter;
    const wasBreak = this.isBreakShot;
    this.isBreakShot = false;
    this.turnCount++;

    const pocketed = shotEvents.pocketedBalls || [];
    const scratched = pocketed.includes(0);
    const eightPocketed = pocketed.includes(8);
    const solidsPocketed = pocketed.filter((id) => id >= 1 && id <= 7);
    const stripesPocketed = pocketed.filter((id) => id >= 9 && id <= 15);
    const objectPocketed = [...solidsPocketed, ...stripesPocketed];

    // Track pocketed trays
    for (const id of solidsPocketed) {
      if (!this.pocketedByGroup.solids.includes(id)) this.pocketedByGroup.solids.push(id);
    }
    for (const id of stripesPocketed) {
      if (!this.pocketedByGroup.stripes.includes(id)) this.pocketedByGroup.stripes.push(id);
    }
    if (eightPocketed) this.pocketedByGroup.eight = true;

    const myGroupBefore = this.groups[shooter];
    // Were all of shooter's balls ALREADY cleared before this shot (i.e. shooter was legally on the 8)?
    // Check if any ball of myGroupBefore is still on table OR was pocketed on this exact shot!
    const myGroupClearedBefore = Boolean(myGroupBefore) &&
      balls.filter((b) => b.group === myGroupBefore && !b.pocketed && !b.dropping).length === 0 &&
      (myGroupBefore === 'solids' ? solidsPocketed.length === 0 : stripesPocketed.length === 0);

    // === 1. BREAK SHOT EVALUATION ===
    if (wasBreak) {
      // 8-ball on the break! (Standard fun pub/APA rule: if clean, instant win; if scratched, loss)
      if (eightPocketed) {
        if (scratched) {
          this.winner = opp;
          this.winReason = 'SCRATCH ON 8-BALL BREAK';
          this.lastSummary = `${this.playerNames[shooter]} SCRATCHED ON 8-BALL — ${this.playerNames[opp]} WINS!`;
          this.lastEventType = 'win';
          return this._result();
        }
        this.winner = shooter;
        this.winReason = '8-BALL ON THE BREAK!';
        this.score[shooter] += 2500;
        this.lastSummary = `8-BALL ON THE BREAK! ${this.playerNames[shooter]} WINS!`;
        this.lastEventType = 'win';
        return this._result();
      }

      if (scratched) {
        this.currentPlayer = opp;
        this.ballInHand = true;
        this.behindHeadString = true; // Kitchen rule on break scratch
        this.streak[shooter] = 0;
        this.lastSummary = `BREAK SCRATCH — ${this.playerNames[opp]} BALL IN HAND (KITCHEN)`;
        this.lastEventType = 'foul';
        return this._result();
      }

      // Legal break: at least one ball pocketed OR at least 4 object balls hit a cushion
      const objectRailHits = [...shotEvents.allRailHits].filter((id) => id !== 0).length;
      if (objectPocketed.length === 0 && objectRailHits < 4) {
        this.currentPlayer = opp;
        this.ballInHand = true;
        this.behindHeadString = false;
        this.streak[shooter] = 0;
        this.lastSummary = `DRY BREAK (<4 RAILS) — ${this.playerNames[opp]} BALL IN HAND`;
        this.lastEventType = 'foul';
        return this._result();
      }

      if (objectPocketed.length > 0) {
        // Table remains OPEN after break (official WPA 8-ball rule) and breaker shoots again!
        this.ballInHand = false;
        this.behindHeadString = false;
        this.streak[shooter] += objectPocketed.length;
        this.score[shooter] += objectPocketed.length * 150;
        this.lastSummary = `${this.playerNames[shooter]} SUNK ${objectPocketed.length} ON BREAK — TABLE OPEN`;
        this.lastEventType = 'good';
        return this._result();
      }

      // Clean dry break (4+ rails, no balls pocketed) -> opponent shoots on open table
      this.currentPlayer = opp;
      this.ballInHand = false;
      this.behindHeadString = false;
      this.lastSummary = `CLEAN BREAK — ${this.playerNames[opp]} TO SHOOT (OPEN TABLE)`;
      this.lastEventType = 'info';
      return this._result();
    }

    // === 2. REGULAR SHOT FOUL CHECKS ===
    const firstHit = shotEvents.firstBallHit;
    const firstHitGroup = firstHit !== null ? getBallGroup(firstHit) : null;

    let foulReason = null;
    if (scratched) {
      foulReason = 'SCRATCH';
    } else if (firstHit === null) {
      foulReason = 'NO BALL HIT';
    } else if (myGroupBefore === null) {
      // Open table: cannot hit 8-ball first
      if (firstHit === 8) foulReason = 'HIT 8-BALL FIRST ON OPEN TABLE';
    } else if (myGroupClearedBefore) {
      if (firstHit !== 8) foulReason = 'MUST HIT 8-BALL FIRST';
    } else {
      if (firstHitGroup !== myGroupBefore) {
        foulReason = `HIT ${firstHitGroup.toUpperCase()} FIRST`;
      }
    }

    // No-rail rule: if no ball pocketed, at least one ball must contact a cushion AFTER first contact
    if (!foulReason && objectPocketed.length === 0 && !eightPocketed) {
      if (shotEvents.railHitsAfterContact.size === 0) {
        foulReason = 'NO RAIL AFTER CONTACT';
      }
    }

    // === 3. 8-BALL POCKETED ===
    if (eightPocketed) {
      if (myGroupClearedBefore && !foulReason) {
        this.winner = shooter;
        this.winReason = 'CLEAN 8-BALL FINISH';
        this.score[shooter] += 1000 + this.streak[shooter] * 100;
        this.lastSummary = `${this.playerNames[shooter]} SINKS THE 8-BALL — VICTORY!`;
        this.lastEventType = 'win';
      } else {
        this.winner = opp;
        this.winReason = scratched
          ? 'SCRATCH ON 8-BALL'
          : (myGroupClearedBefore ? `FOUL ON 8-BALL (${foulReason})` : 'EARLY 8-BALL POCKETED');
        this.score[opp] += 500;
        this.lastSummary = `${this.winReason} — ${this.playerNames[opp]} WINS!`;
        this.lastEventType = 'win';
      }
      return this._result();
    }

    // === 4. HANDLE NON-8 FOUL ===
    if (foulReason) {
      this.currentPlayer = opp;
      this.ballInHand = true;
      this.behindHeadString = false;
      this.streak[shooter] = 0;
      this.lastSummary = `FOUL: ${foulReason} — ${this.playerNames[opp]} BALL IN HAND`;
      this.lastEventType = 'foul';
      return this._result();
    }

    // === 5. LEGAL SHOT — GROUP ASSIGNMENT & CONTINUATION ===
    this.ballInHand = false;
    this.behindHeadString = false;

    if (myGroupBefore === null) {
      // Open table: assign group if shooter pocketed any non-8 ball!
      if (solidsPocketed.length > 0 && stripesPocketed.length === 0) {
        this.groups[shooter] = 'solids';
        this.groups[opp] = 'stripes';
        this.streak[shooter] += solidsPocketed.length;
        this.score[shooter] += solidsPocketed.length * 150;
        this.lastSummary = `${this.playerNames[shooter]} TAKES SOLIDS (1–7)`;
        this.lastEventType = 'good';
        return this._result();
      }
      if (stripesPocketed.length > 0 && solidsPocketed.length === 0) {
        this.groups[shooter] = 'stripes';
        this.groups[opp] = 'solids';
        this.streak[shooter] += stripesPocketed.length;
        this.score[shooter] += stripesPocketed.length * 150;
        this.lastSummary = `${this.playerNames[shooter]} TAKES STRIPES (9–15)`;
        this.lastEventType = 'good';
        return this._result();
      }
      if (solidsPocketed.length > 0 && stripesPocketed.length > 0) {
        // Both sunk on open table: assign group of the FIRST ball pocketed
        const firstObj = objectPocketed[0];
        const chosen = getBallGroup(firstObj);
        this.groups[shooter] = chosen;
        this.groups[opp] = chosen === 'solids' ? 'stripes' : 'solids';
        this.streak[shooter] += objectPocketed.length;
        this.score[shooter] += objectPocketed.length * 150;
        this.lastSummary = `${this.playerNames[shooter]} TAKES ${chosen.toUpperCase()}`;
        this.lastEventType = 'good';
        return this._result();
      }

      // Clean miss on open table -> switch turn
      this.currentPlayer = opp;
      this.streak[shooter] = 0;
      this.lastSummary = `${this.playerNames[opp]}'S TURN — TABLE OPEN`;
      this.lastEventType = 'info';
      return this._result();
    }

    // Groups already assigned
    const myPocketed = myGroupBefore === 'solids' ? solidsPocketed : stripesPocketed;
    if (myPocketed.length > 0) {
      this.streak[shooter] += myPocketed.length;
      this.score[shooter] += myPocketed.length * (150 + Math.min(4, this.streak[shooter] - 1) * 50);
      const onEightNow = this.isShootingForEight(balls, shooter);
      const ballList = myPocketed.map((id) => `#${id}`).join(', ');
      this.lastSummary = onEightNow
        ? `${this.playerNames[shooter]} SUNK ${ballList} — NOW ON THE 8-BALL!`
        : `${this.playerNames[shooter]} SUNK ${ballList} — SHOOT AGAIN`;
      this.lastEventType = 'good';
      return this._result();
    }

    // Legal miss (or only pocketed opponent's ball) -> turn passes
    this.currentPlayer = opp;
    this.streak[shooter] = 0;
    const oppOnEight = this.isShootingForEight(balls, opp);
    this.lastSummary = oppOnEight
      ? `${this.playerNames[opp]}'S TURN — SHOOTING FOR 8-BALL`
      : `${this.playerNames[opp]}'S TURN (${this.groups[opp].toUpperCase()})`;
    this.lastEventType = 'info';
    return this._result();
  }

  _result() {
    return {
      winner: this.winner,
      winReason: this.winReason,
      currentPlayer: this.currentPlayer,
      ballInHand: this.ballInHand,
      behindHeadString: this.behindHeadString,
      summary: this.lastSummary,
      eventType: this.lastEventType,
    };
  }
}

export function getBallColor(id) {
  return BALL_SPECS[id]?.color || '#ffffff';
}
