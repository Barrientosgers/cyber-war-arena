import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/sim/engine';
import { describeStage } from '../../src/ui/stageDescription';

describe('describeStage', () => {
  it('names the three nations, their doctrines and the match', () => {
    const engine = new Engine({ seed: 6 });
    const text = describeStage(engine.state);
    for (const name of ['Aurora', 'Ember', 'Nyx']) expect(text).toContain(name);
    expect(text).toContain('Season 1, match 1');
    expect(text).toContain('holds no machines in rival networks');
    expect(text).toContain('0 machines currently captured');
  });

  it('says who holds which machine inside whom', () => {
    const engine = new Engine({ seed: 6 });
    const aurora = engine.state.nations.find((n) => n.id === 'aurora');
    aurora?.held.ember.push('mail', 'dc');
    const text = describeStage(engine.state);
    expect(text).toContain('holds Mail, Domain ctrl inside Ember');
    expect(text).toContain('2 machines currently captured');
  });

  it('mentions an alliance and the winner of a finished match', () => {
    const engine = new Engine({ seed: 6 });
    engine.begin();
    engine.runMatch(2000);
    const winner = engine.state.lastResult?.winner as string;
    expect(describeStage(engine.state).toLowerCase()).toContain(`${winner} just won the match`);
    const [a, b] = engine.state.nations;
    if (a && b) {
      a.ally = b.id;
      expect(describeStage(engine.state)).toContain('allied with');
    }
  });
});
