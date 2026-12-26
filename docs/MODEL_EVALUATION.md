# Model evaluation

Status: Phase 0, desk study, 2026-12-25. **No model has been tested on pickleball footage by this project yet.** Nothing here shows that a call can be made automatically.

Every figure carries one of these labels:

- **Published**: reported by the model's authors or another named source. Not checked by us.
- **Measured**: we ran it. The conditions are given.
- **Simulated**: calculated from geometry with [`ml/feasibility/geometry_sim.py`](../ml/feasibility/geometry_sim.py). A best case, not an accuracy result.
- **Untested**: nobody has shown it, as far as we found.

## 1. Conclusions

1. **No ready-made pickleball model is good enough to ship.** The published pickleball trackers are trained or tested on one match each.
2. **Start ball tracking from WASB**, a small MIT-licensed network. It has to be retrained on phone footage of pickleball, and made cheaper to run on a phone.
3. **Sidelines and the near baseline are worth testing for automatic calls. The far baseline should stay review-only.** Camera height matters more than frame rate in the simulation.
4. **Use YOLOX or RTMPose for players, and hand-tapped court corners first.** Avoid Ultralytics YOLO unless this project accepts the AGPL licence.
5. **Leave Gemma 4 and Qwen out for now.** They cannot see a bounce, and they are large downloads.
6. **Footage decides the rest.** Section 8 lists what to film.

## 2. Ball detection and tracking

| Candidate | Size | Published result | Code licence | View |
|---|---|---|---|---|
| [WASB](https://github.com/nttcom/WASB-SBDT) | 1.5 M parameters | Tennis F1 94.0 (three frames at a time) or 95.6 (one at a time), counting a hit within 4 px ([paper](https://arxiv.org/pdf/2311.05237)) | MIT | **First choice to retrain** |
| [BlurBall](https://github.com/cogsys-tuebingen/blurball) | about 1.5 M | Table tennis F1 97.2; also estimates blur length and angle ([paper](https://arxiv.org/pdf/2509.18387)) | MIT | **Second choice.** Blur gives direction and speed, which helps locate a bounce |
| [TrackNetV3](https://github.com/qaz812345/TrackNetV3) | 11.3 M | Badminton F1 98.6 | MIT | Accuracy reference on a computer; too heavy for a phone |
| [TrackNetV4](https://github.com/TrackNetV4/TrackNetV4) | 11.3 M | Badminton F1 95.8 in the V5 paper's comparison | MIT | No advantage found |
| [TrackNetV5](https://arxiv.org/abs/2512.02789) | 14.8 M | Badminton F1 98.6 | No code or licence found | Not usable |
| TrackNetV6 | Not read | [Paper](https://dl.acm.org/doi/10.1145/3805622.3810690) could not be opened | Unknown | Check later; its title claims a light design |
| Ordinary object detectors | varies | YOLOv7 scored F1 68.0 against 98.6 for TrackNetV3 on the same badminton test (TrackNetV3 authors) | varies | Poor fit for a tiny, blurred ball |

These scores come from different tests, so they do not rank the models against each other except where one source compared them.

### Pickleball-specific work

| Project | What it reports | Why it is not enough |
|---|---|---|
| [pickleballOS](https://github.com/Ovar9000/pickleballOS) (MIT) | On 216 hand-labelled frames: F1 0.74 for its improved classical tracker, 0.73 for its best learned model, whose threshold was picked on the test set | One video. Weights are not included. Most misses are hidden balls and small balls in the far half |
| [hudsong.dev](https://www.hudsong.dev/pickleball) | 94.1% accuracy, 87.8% precision with TrackNetV2 | One professional match. The author reports overfitting. No licence stated |
| [TrackNet-Pickleball](https://github.com/AndrewDettor/TrackNet-Pickleball) | Transfer learning from TrackNetV2 | No licence file, so no permission to reuse it |

The pickleballOS result is the most useful warning: its score fell from 0.84 to 0.70 when labels made by software were replaced with labels made by people.

[RacketVision](https://arxiv.org/pdf/2511.17045) (435,179 frames, MIT) covers tennis, table tennis and badminton, not pickleball. It could help with pre-training, subject to the caution in section 6.

### Cost to run

**Measured** on a 4-core Intel Xeon cloud machine, Chrome 159, onnxruntime-web 1.31.1, WebAssembly only, random input, median of 8 runs (3 for TrackNetV3). WASB and TrackNetV3 used untrained weights, which have the same amount of work but say nothing about accuracy. **This is not a phone result.**

| Network | Work per run | File | 1 thread | 4 threads |
|---|---|---|---|---|
| WASB, 512×288, 3 frames per run | 28.2 GMACs | 5.2 MB | 1,654 ms | 445 ms (148 ms per frame) |
| TrackNetV3 tracking network, 8 frames per run | 113.8 GMACs | 45.3 MB | not run | 1,536 ms (192 ms per frame) |
| YOLOX-Nano, 416×416 | 1.08 GFLOPs (published) | 3.7 MB | 60 ms | 22 ms |

WASB on WebAssembly manages about 7 frames per second here, against a camera delivering 30 to 60. So live tracking needs WebGPU, a smaller network, or both. WebGPU speed on phones is **untested**. Ways to close the gap, in the order to try them:

1. Analyse only the seconds around each possible bounce, right after the rally, instead of every frame live.
2. Run on a crop that follows the ball. This also keeps far-court detail, because shrinking 1080p to 512×288 turns a 6 px ball into 1.6 px.
3. Train a narrower WASB.

## 3. Players and pose

| Candidate | Published result | Licence | View |
|---|---|---|---|
| [YOLOX-Nano / Tiny](https://github.com/Megvii-BaseDetection/YOLOX) | COCO AP 25.8 / 32.8; 0.91 M / 5.06 M parameters | Apache 2.0 | **First choice for players** |
| [RF-DETR Nano](https://roboflow.com/blog/apache-2-rf-detr-vs-agpl) | COCO AP 48.4; 30.5 M parameters | Apache 2.0 for Nano to Large; other sizes differ | More accurate, much larger. Fallback |
| [Ultralytics YOLO](https://www.ultralytics.com/license) | Not compared | AGPL-3.0 or a paid licence | **Avoid.** Ultralytics says AGPL covers the whole application and models you train yourself |
| [RTMPose-t / s](https://arxiv.org/pdf/2303.07399) | COCO AP 67.1 / 71.1; 9 / 14 ms per person on a Snapdragon 865 in native code | Apache 2.0 | **First choice for feet**, run on each player's box |
| [MediaPipe Pose](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/index) | No speed table on its page | Code Apache 2.0; confirm the model file's terms | Easy to try. Defaults to one person; doubles needs four |

None of these has been tested on foot-to-line contact. General pose scores do not measure whether a shoe is touching a 5 cm line, so kitchen and foot faults stay **untested**.

## 4. Court calibration

| Option | Finding | View |
|---|---|---|
| Player taps court points, then the app refines them to the painted lines | No model or licence needed. Accuracy limit simulated in section 5 | **Build first** |
| [TennisCourtDetector](https://github.com/yastrebksv/TennisCourtDetector) | 1.83 px median error on broadcast tennis | No licence file, tennis only. Do not use |
| [Pickleball court keypoints](https://universe.roboflow.com/xuann-bacc-ujr91/pickle-court-keypoints-nluo7) | 1,135 images, CC BY 4.0, no published accuracy | Possible training data for assisted detection, after checking where the images came from |

Bounce and contact detection have no ready-made pickleball model that we found. Plan to calculate bounces from the ball's path, with a learned model only if that fails. Paddle sound could help find contacts; that is an untested idea.

## 5. What one phone can resolve

**Simulated**, 1080p. The error is the distance across the line within which 95% of simulated bounces fell. It assumes the ball is found in all 12 frames around the bounce with 1.5 px of random error, at 10 m/s and 60 fps. It leaves out blur, hidden balls, lens distortion and detector mistakes, all of which make it worse.

Phone 4.6 m behind the baseline, 2.5 m high, main lens:

| Line | Ball width | 1 px across the line | Bounce error | Calibration error | Combined (approx.) | Proposal |
|---|---|---|---|---|---|---|
| Near sideline | 15 px | 0.8 cm | 2.2 cm | 1.4 cm | 2.6 cm | Test for automatic calls |
| Near baseline | 21 px | 0.7 cm | 3.0 cm | 1.4 cm | 3.3 cm | Test; players may block the view |
| Far sideline | 6.5 px | 1.8 cm | 4.3 cm | 4.0 cm | 5.9 cm | Test clear calls only |
| Far kitchen line (serves) | 7.7 px | 5.3 cm | 15 cm | 6.3 cm | 16 cm | Clear calls at most |
| Far baseline | 5.8 px | 9.3 cm | 27 cm | 14 cm | 31 cm | Review only |

A painted line is 5 cm wide and the ball is about 7.4 cm.

- **Height helps most.** Bounce error at the far baseline is about 40 cm at 1.5 m high, 27 cm at 2.5 m and 15 cm at 4 m.
- **Finding the ball's centre precisely beats frame rate.** Cutting pixel error from 1.5 to 0.5 px cuts the bounce error by about three. Going from 60 to 120 fps barely changes it in the simulation. Real footage may differ, because more frames also means less blur and more chances to see the ball.
- **Beside the net is a trade, not a fix.** From 6 m to the side at 2.5 m high, far-baseline bounce error falls to about 12 cm, but sideline error rises to about 20 cm.
- **An airborne ball must never be mapped to the court.** Even at the moment of contact, the ball's centre is 3.7 cm up. Treating it as ground level shifts a far-baseline call by 27 cm from 2.5 m high. A ball 30 cm up appears 2.5 m too deep.
- **Shutter speed matters.** A 45 mph ball smears over 4.5 ball widths at 1/60 s, and about half a ball width at 1/500 s.

Full output: [`geometry_results.txt`](../ml/feasibility/geometry_results.txt).

For comparison, [SwingVision](https://apps.apple.com/US/app/id989461317) already offers single-phone pickleball line calls in a native iPhone app, so the idea is commercially plausible. We found no independent accuracy figure for it. Hawk-Eye's often-quoted 3.6 mm error comes from a dedicated installed system and is not a fair target.

## 5a. Hearing called scores

| Option | Decision | Why |
|---|---|---|
| Safari's own speech recognition | No | May send sound to Apple without saying so. An [open bug](https://bugs.webkit.org/show_bug.cgi?id=321436) reports that it stops giving results on iOS 27, including after the phone speaks |
| sherpa-onnx keyword model, GigaSpeech, 3.3M parameters | **Used** | 5.3 MB, Apache-2.0. Runs in the browser with ONNX Runtime Web |
| sherpa-onnx streaming zipformer, 20M | No | 43 MB, over the host's file limit. It returned nothing usable for lone numbers in our trial, for a reason we did not look into |
| Moonshine tiny | Not tried | MIT, but over 100 MB in the form we found |

Version `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01`, int8 files. The model card says Apache-2.0. It was trained on GigaSpeech, whose own terms should be read before any commercial use. The runtime is ONNX Runtime Web 1.20.1 on plain WebAssembly, because later versions are reported to fail on iOS 26 ([DEVICE_COMPATIBILITY.md](DEVICE_COMPATIBILITY.md) §4). Results: [voice calls report](reports/voice-calls.md).

## 6. Licences and training data

An MIT or Apache licence on code does not settle the rights in the video a model was trained on. The published tennis, badminton and table tennis models mostly learned from broadcast or online footage. We have not confirmed that their weights can be redistributed.

- **For evaluation:** use published weights freely as a comparison.
- **For the shipped app:** plan to train from scratch or from cleared data, using footage whose players have agreed to it.
- **Before any model ships:** record its version, source, file hash, code licence, weight licence, training data and evaluation report.

This is an engineering reading of the licences, not legal advice.

## 7. Gemma 4 and Qwen

| | Gemma 4 E2B | Qwen3.5-0.8B |
|---|---|---|
| Licence | [Apache 2.0](https://ai.google.dev/gemma/docs/core/model_card_4) | [Apache 2.0](https://huggingface.co/Qwen/Qwen3.5-0.8B) |
| Input | Images; video as frames, up to 60 s at **one frame per second** | Images and video |
| Size | [2.58 GB](https://developers.google.com/edge/litert-lm/models/gemma-4) in Google's phone format | Not stated on its page |
| Phone speed | 56 tokens/s on iPhone 17 Pro, 52 on Galaxy S26 Ultra, in Google's runtime, not a browser | Not found |
| Pickleball accuracy | Untested | Untested |

A bounce lasts a few thousandths of a second, so one frame per second cannot show it. In one [detailed bug report](https://github.com/huggingface/transformers.js/issues/1827), iPhone web pages were stopped at 2 GB of memory, and about 0.8 GB of model data was the largest that worked. Gemma 4 E2B is well over that. Qwen3.5-0.8B might fit.

The only role worth testing later is describing a clip after a rally. Neither model should suggest a call or touch the score. A smaller Qwen4 has been [announced but not released](https://mungomash.com/ai/qwen/versions/) as far as we found, so look again before starting that work.

## 8. Footage needed

No footage has been supplied. Everything above is what can be concluded without it.

**Smallest first step: one full game** (see section 10)

- Phone horizontal on a tripod behind the baseline, as high as is safe, main lens, whole court in view. It must not move during the game.
- 1080p at 30 fps is enough for this step, because it looks at players rather than the ball. Sound on.
- Record without stopping, from before the first serve until after the last rally, at a normal pace.
- The server calls the score out loud before every serve, as the rules already ask.
- Afterwards, write down the format, who served first and the final score.

The called scores give the true result of each rally, so nobody has to label the video by hand from nothing. One game shows whether the idea works. It cannot prove an accuracy figure.

**First look at line calls (about 40 minutes of filming)**

| Clip | Length | Purpose |
|---|---|---|
| Empty court, all lines visible, from each mount position | 1 min each | Calibration error |
| Balls dropped or tossed near each line, with the landing spot marked and measured | 10 per line | **The only source of true landing positions.** Tests the table in section 5 |
| Real play from behind the baseline, as high as is safe | 15 min | Ball tracking, bounces |
| Real play from beside the net, same court | 10 min | Compare mount positions |
| Part of the above in low light or indoors | 5 min | Blur and noise |

Camera settings: phone horizontal, 1080p at 60 fps, main lens, stabilisation off if possible, original files rather than versions sent through a messaging app. Note the phone model, mount height and distance from the baseline. A second phone filming one line from close up at 240 fps would give a reference for close calls. Everyone filmed must agree, and footage never goes in this public repository.

**Later, to validate a rule:** at least 5 separate matches for assisted calls and 10 unseen matches for automatic calls, as set in [TEST_PLAN.md](TEST_PLAN.md) §6, across different courts, ball colours, lighting and phones. Training and test clips must come from different matches.

**What the first look decides**

| Question | Continue if (proposed) | Otherwise |
|---|---|---|
| Can the ball be found near a bounce? | A retrained tracker finds it in at least 90% of visible frames, counting the 5 frames either side of the bounce | Collect more footage, or change the mount |
| Is the landing position good enough? | 95% of measured drops are within 6 cm at a sideline | That line stays review-only |
| Can a phone keep up? | Results within 3 s of the rally ending, for 30 minutes | Smaller network, then a native app |

## 9. Not done

- No accuracy test on pickleball, by any model.
- No phone run of any model, and no WebGPU timing.
- Published weights were not downloaded: they sit on hosts this work could not reach.
- The simulation does not cover the near kitchen line, foot position or blur.

## 10. A shorter route to an automatic score

Added 2026-12-26. Keeping score does not need line calls. **The next serve already shows who won the last rally**, because the rules fix who serves next, from which side, and what score is called. The logic is rule [SCO-NEXT-SERVE](RULES_MATRIX.md#sco-next-serve).

**Measured** by checking every score a game to 11 can reach, up to 13 points each. The share of scores where the clue always settles who won, if every reading is right and no rally is replayed:

| What the app can tell at the next serve | Singles | Doubles, rally scoring | Doubles, side-out |
|---|---|---|---|
| Which end serves | 100% | 100% | 55% |
| Which end, and left or right | 100% | 100% | 55% |
| Which end, side and which partner | 100% | 100% | 100% |
| The called score alone | 100% | 89% | 100% |

These are facts about the rules, **not detection accuracy**. With replays, the end alone settles almost nothing, but end and side together match the figures above.

Ordinary doubles is the hard case. When the first server wins, they switch sides and serve again. When they lose, their partner serves from that same spot. The camera then has to tell partners apart, or hear the score.

**Why this is easier than line calls**

- It looks at people, not a 6 px ball. A player at the far baseline is about 137 px tall at 1080p (**simulated**, phone 2.5 m high), and left and right servers are about 230 px apart.
- It works at 30 fps, and a few frames per second may be enough. YOLOX-Nano took 22 ms per frame on a cloud machine (section 2). Speed on a phone is **untested**.
- Paddle sound may help mark when a rally starts and ends. In padel, a related sport, sound alone found hits with [F1 of 92%](https://openaccess.thecvf.com/content/CVPR2024W/CVsports/papers/Decorte_Multi-Modal_Hit_Detection_and_Positional_Analysis_in_Padel_Competitions_CVPRW_2024_paper.pdf) (**published**). Pickleball is **untested**, and neighbouring courts will confuse it.

**What it cannot do**

- The score updates when the next serve starts, not when the rally ends.
- The last rally of a game has no next serve, so someone must call the final score or confirm the end of the game.
- It never explains why a rally was won, and it follows the players' own calls instead of judging them.
- Mistakes add up. If each reading is right 95% of the time, a 40-rally game comes out fully right about 13% of the time. At 99% it is about 67%. So the camera and the called score should check each other, and disagreement should ask the players.

**Data search.** We found no openly licensed set of full pickleball matches with serves or rally winners marked. The public projects we could read either report no rally accuracy or tested on about a minute of video. One [badminton project](https://github.com/seafood-rice/Good-Badminton/pull/39) that tried to learn winners from video rejected its own model as not accurate enough. Small image sets for players, paddles and courts exist (section 4). Player detectors are already trained on people, so footage is needed first to test this route, not to train it.

**Order of work**

1. One filmed game, with the score called aloud.
2. Run player detection on it and count how often it reads the server's end, side and identity correctly.
3. Compare with the called score. If the readings are good, show them in the app without changing the score, then ask players to confirm, then apply automatically once [TEST_PLAN.md](TEST_PLAN.md) §6 is met.
