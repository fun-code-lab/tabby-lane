# Difficulty report

Output of `npm run sim:difficulty` (40 seeds per minigame) at the end of P3 (the MVP). A "perfect"
bot must clear every difficulty; the "reasonable" bot must fall inside the target band of each one
(SPEC §8, FR-7). Regenerate it with the same command after any change to a balance file.

```

box-trip (40 seeds)
  difficulty perfect   reasonable  target
  relaxed    100 %     100 %       90 %–100 %
  normal     100 %     57 %        35 %–75 %
  challenge  100 %     35 %        5 %–40 %
  ladder: pass

kitchen (40 seeds)
  difficulty perfect   reasonable  target
  relaxed    100 %     100 %       90 %–100 %
  normal     100 %     73 %        35 %–75 %
  challenge  100 %     13 %        5 %–40 %
  ladder: pass

kittens (40 seeds)
  difficulty perfect   reasonable  target
  relaxed    100 %     100 %       90 %–100 %
  normal     100 %     55 %        35 %–75 %
  challenge  100 %     25 %        5 %–40 %
  ladder: pass

kneading (40 seeds)
  difficulty perfect   reasonable  target
  relaxed    100 %     100 %       90 %–100 %
  normal     100 %     68 %        35 %–75 %
  challenge  100 %     18 %        5 %–40 %
  ladder: pass

cap-golf (40 seeds)
  difficulty perfect   reasonable  target
  relaxed    100 %     100 %       90 %–100 %
  normal     100 %     65 %        35 %–75 %
  challenge  100 %     23 %        5 %–40 %
  ladder: pass

rising-water (40 seeds)
  difficulty perfect   reasonable  target
  relaxed    100 %     98 %        90 %–100 %
  normal     100 %     57 %        35 %–75 %
  challenge  100 %     20 %        5 %–40 %
  ladder: pass

```
