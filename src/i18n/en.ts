// English text (FR-26). Every visible string of the interface lives here and in `es.ts`, which
// must have exactly the same keys (a test checks it). `{name}` marks a value filled in at run time.
// The product name is not here: it comes from `src/app/config.ts`.
export const en = {
  'common.back': 'Back',
  'common.ok': 'OK',
  'common.cancel': 'Cancel',
  'common.on': 'On',
  'common.off': 'Off',

  'title.continue': 'Continue',
  'title.newGame': 'New game',
  'title.settings': 'Settings',
  'title.credits': 'Credits',
  'title.tagline': 'A street cat, a street full of doors.',

  'confirm.title': 'Start a new game?',
  'confirm.body': 'This erases the progress saved on this device.',
  'confirm.erase': 'Erase and start',
  'confirm.keep': 'Keep my game',

  'notice.title': 'Saved game',
  'notice.corrupt': 'The saved game could not be read, so a new game was started.',
  'notice.noStorage':
    'This device does not let the game save. Your progress will be lost when you close the page.',

  'rotate.title': 'Please rotate your device',
  'rotate.body': 'This game is played in landscape.',

  'difficulty.label': 'Difficulty',
  'difficulty.relaxed': 'Relaxed',
  'difficulty.normal': 'Normal',
  'difficulty.challenge': 'Challenge',

  'button.left': 'Left',
  'button.right': 'Right',
  'button.up': 'Jump',
  'button.down': 'Down',
  'button.action': 'Action',
  'button.pause': 'Pause',
  'button.restart': 'Restart',

  'place.play': 'Play',
  'place.verb': 'Skill',
  'place.stars': 'Stars',
  'place.starsOf': '{n} of 3 stars',
  'place.best': 'Best time: {time}',
  'place.bestNone': 'Best time: not cleared yet',
  'place.cans': 'Most cans: {have} of {total}',
  'place.locked': 'Locked',
  'place.gate': 'Clear {need} minigames — {have}/{need}',
  'place.gateOne': 'Clear 1 minigame — {have}/1',
  'place.soon': 'Coming soon',
  'place.soonBody': 'This place opens in a later version.',

  'verb.sneak': 'Sneak',
  'verb.jump': 'Jump',
  'verb.herd': 'Herd',
  'verb.rhythm': 'Rhythm',
  'verb.aim': 'Aim',
  'verb.climb': 'Climb',
  'verb.hush': 'Stay quiet',
  'verb.freeze': 'Freeze',
  'verb.stack': 'Push and stack',
  'verb.chase': 'Chase',
  'verb.dash': 'Dash',
  'verb.ride': 'Ride',
  'verb.all': 'Everything',

  'placeName.lobby-door': 'Building lobby',
  'placeName.kitchen-window': 'Kitchen window',
  'placeName.manhole': 'Manhole',
  'placeName.courtyard-gate': 'Courtyard gate',
  'placeName.bedroom-window': 'Bedroom window',
  'placeName.hallway-cat-flap': 'Hallway cat flap',
  'placeName.street-lamp': 'Street lamp',
  'placeName.library-door': 'Library door',
  'placeName.toy-shop-window': 'Toy shop window',
  'placeName.living-room-window': 'Living-room window',
  'placeName.car-park-ramp': 'Car park ramp',
  'placeName.building-site-fence': 'Building site fence',
  'placeName.vet-clinic-door': 'Vet clinic door',
  'placeName.alley-box': 'The den',

  'minigame.box-trip.name': 'The Travelling Box',
  'minigame.kitchen.name': 'Kitchen Chaos',
  'minigame.kittens.name': 'Kitten Daycare',
  'minigame.kneading.name': 'Biscuit Making',
  'minigame.cap-golf.name': 'Bottle-Cap Golf',
  'minigame.rising-water.name': 'Rising Water',
  'minigame.library.name': 'Quiet, Please',
  'minigame.plush-shop.name': 'Strike a Pose',
  'minigame.cushion-stack.name': 'Cushion Tower',
  'minigame.moth.name': 'Moth and Lamp',
  'minigame.cart-run.name': 'Trolley Dash',
  'minigame.hoist.name': 'The Hoist',
  'minigame.vet-escape.name': 'Vet Escape',

  'minigame.box-trip.goal':
    'Reach the lift without being seen. Hide when a watcher looks your way.',
  'minigame.kitchen.goal': 'Jump over the counters to the fish. Watch the warnings.',
  'minigame.kittens.goal': 'Carry the kittens back to the basket before they wander into danger.',
  'minigame.kneading.goal':
    'Knead on each breath, left and right in turn, without waking the owner.',
  'minigame.cap-golf.goal':
    'Aim up or down, hold action and let go to swat the cap under the furniture.',
  'minigame.rising-water.goal':
    'Climb the pipes and ladders up to the hatch. When the shaft rumbles, get above the dashed line.',
  'minigame.library.goal': 'Reach the warm radiator. Sneak, and watch the hush meter.',
  'minigame.plush-shop.goal':
    'Walk to the stockroom. When the humming stops, freeze in the pose shown: up sits, down lies, action raises a paw.',
  'minigame.cushion-stack.goal':
    'Push the cushions, the basket and the stool along the floor, and over the edges to stack a stair up to the treat. They cannot be pulled. Count the pushes, and be quick: the owner comes home.',
  'minigame.moth.goal':
    'Jump from the bench, the bins and the postbox to touch the pale moths round the lamp. Catches less than 3 seconds apart make a chain. Falling leaves are not moths: touching one catches nothing.',
  'minigame.cart-run.goal':
    "Ride the trolley down the ramp to the gate. Right pushes and left brakes; jump hops cones, kerbs and puddles; down ducks under the bars. When a car's lights come on, brake: it is about to back out. Three wobbles tip the trolley.",
  'minigame.hoist.goal':
    'Climb the scaffold to the flag, by the ladders or by riding the hoist: the blinking lamp is its next stop. Duck under swinging planks and keep off a deck where a shadow grows: a bucket falls there. A hit costs 2 seconds.',
  'minigame.vet-escape.goal': 'Sneak, jump and dash out of the vet clinic.',

  'intro.inputs': 'You use',
  'intro.go': 'Go!',
  'intro.anyKey': 'Press any key or button to start',

  'hud.label': 'Game status',
  'hud.time': 'Time',
  'hud.goal': 'Goal',
  'hud.cans': 'Cans',

  'pause.title': 'Paused',
  'pause.resume': 'Resume',
  'pause.restart': 'Restart',
  'pause.settings': 'Settings',
  'pause.street': 'Back to the street',
  'pause.title-screen': 'Quit to title',
  'pause.travel': 'Go to {place}',

  'area.home-block': 'The block',
  'area.gardens': 'Gardens',
  'area.high-street': 'High street',
  'area.works': 'The works',
  'area.night': 'After dark',

  'results.cleared': 'Cleared!',
  'results.failed': 'Not this time',
  'results.timeOut': "Time's up",
  'results.stars': 'Stars earned',
  'results.best': 'Best',
  'results.time': 'Time: {time}',
  'results.cans': 'Cans: {have} of {total}',
  'results.retry': 'Retry',
  'results.street': 'Street',

  'settings.title': 'Settings',
  'settings.music': 'Music volume',
  'settings.effects': 'Effects volume',
  'settings.language': 'Language',
  'settings.shake': 'Screen shake',
  'settings.touch': 'Touch buttons',
  'settings.fullscreen': 'Full screen',
  'settings.hint': 'Left and right change a value.',
  'touch.auto': 'Auto',
  'touch.always': 'Always',
  'touch.never': 'Never',
  'language.en': 'English',
  'language.es': 'Español',

  'den.wallet': 'Cans to spend: {cans}',
  'den.hint': 'Buy things for the den with your cans. They only decorate it.',
  'den.list': 'Things for the den',
  'den.buy': 'Buy for {price} cans',
  'den.poor': 'Not enough cans: {price} needed, {missing} more',
  'den.hide': 'In the den. Press to hide',
  'den.show': 'Hidden. Press to show',
  'den.item.blanket': 'Blanket',
  'den.item.bowl': 'Bowl',
  'den.item.scratching-post': 'Scratching post',
  'den.item.lamp': 'Lamp',
  'den.item.plant': 'Plant',
  'den.item.cushion': 'Cushion',
  'den.item.poster': 'Poster',
  'den.item.toy-mouse': 'Toy mouse',

  'credits.title': 'Credits',
  'credits.free': 'Free and open-source software under the MIT licence.',
  'credits.art': 'All the pixel art and music were written as code for this game.',
  'credits.generated':
    'The art, the music and the sounds were generated by AI coding agents and written as code in this repository: there are no image or sound files, and nothing was copied from another game.',
  'credits.tech': 'Made with TypeScript, Phaser and ZzFX.',
  'credits.thanks': 'Thank you for playing, and for helping the cat home.',

  'ending.title': 'Home at last',
  'ending.text':
    'The cat is out of the clinic and back in the alley, with the sun going down. The whole street comes to wave. Time for a long, warm nap.',
  'ending.continue': 'Continue',
} as const;

export type MessageKey = keyof typeof en;
