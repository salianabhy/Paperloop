// Conversational, teacher-style spoken explanations synced to Paperloop's interactive diagrams.
// Keeps captions crisp while giving the narrator a rich, engaging explanation to walk through.

const CURATED_SCRIPTS = {
  attention: [
    'Look at this sentence: The robot picked up the cup because it was empty. As a human, you immediately know the word "it" means the cup, not the robot. Click any word on the diagram to see how self-attention connects distant words directly in a single step, without passing clues slowly down a chain.',
    'Here is why Transformers changed everything. Look at the vertical timeline line sweeping across both lanes. Older recurrent networks had to read one word at a time, leaving later words stuck waiting. A Transformer processes every word in parallel, linking the whole sentence at once during training.',
    'Now let us open up the math in this dark card. Each word sends out a query and scores it against every key, dividing by the square root of the dimension so the numbers stay stable. Softmax converts those raw scores into clean percentages that add up to one hundred percent. Try adjusting the temperature slider to see how sharper focus concentrates attention on the cup.',
    'Instead of looking at the sentence in only one way, the Transformer runs eight attention heads in parallel. One head can track pronouns, another can track the subject, and another can focus on adjectives. Because all words enter at once, sine and cosine position waves stamp each token with its exact order.',
    'During translation, the decoder reads the encoded sentence while predicting one target word at a time. Notice the blue triangular mask in the center. Every future position is blocked with negative infinity, so the model can never cheat by peeking ahead at the answer it has not written yet.',
    'So what was the payoff? On the WMT 2014 English to German benchmark, the big Transformer reached 28.4 BLEU, beating earlier convolutional and recurrent models. The catch is that comparing every word pair grows quadratically with length. Drag the context slider to watch how quickly the number of attention pairs explodes.',
  ],
  nerf: [
    'Imagine taking just two photos of an object and sliding a virtual camera cleanly through the empty space between them. Drag the camera angle slider on the arc to see how NeRF generates brand new viewpoints that were never photographed.',
    'Instead of storing a heavy 3D mesh, NeRF trains a compact neural network to act like a continuous scene. You hand it any 3D point and viewing angle, and it predicts two things: how solid that spot is, and what color it emits from that exact direction.',
    'To render a single pixel, NeRF shoots a ray straight from the camera through the scene and samples points along the way. Nearby opaque surfaces block light coming from objects behind them. Slide the ray up and down to see the front red sphere hide the blue sphere behind it.',
    'Training happens in a clean differentiable loop. First render pixels along camera rays, then compare them against the real photographs using squared error, and push that mistake backward into the network weights until the virtual scene matches reality.',
    'On realistic synthetic objects, NeRF reached 31.01 decibels PSNR, comfortably ahead of earlier view synthesis baselines. The main trade-off is speed: optimizing a single static scene still took around twelve hours per scene.',
  ],
  diffusion: [
    'How can a computer turn pure random TV static into a crisp picture? Diffusion starts backward: take a clear image and slowly add tiny amounts of Gaussian noise until nothing recognizable remains. Scrub the slider to watch signal give way to noise.',
    'Here is the full forward noise schedule across five snapshots, from timestep zero to one thousand. At each step, the variance schedule mixes in just enough noise that the final result behaves like pure Gaussian randomness.',
    'Now comes the clever part. Instead of asking a neural network to paint an entire picture from scratch, DDPM trains a U-Net with skip connections to look at a noisy image and simply estimate the noise that was just added.',
    'Once that noise predictor is trained, you can run the film in reverse. Begin with fresh random static, subtract a tiny slice of predicted noise, and repeat. Watch the mountain landscape gradually sharpen out of complete randomness.',
    'On CIFAR-10, this simple denoising recipe achieved an impressive 3.17 FID score, rivaling the best generative adversarial networks. The catch was latency: generating a single clean image needed a thousand sequential steps.',
  ],
  vit: [
    'A language Transformer reads sentences made of words. Vision Transformer asks a bold question: what if a photo could be sliced into a grid of square patches and read just like words in a sentence? Click any patch to inspect its token.',
    'Each sixteen-by-sixteen pixel patch is flattened into a long strip of numbers and projected by a linear layer into a vector. Then a learned position code is added so the model remembers where every patch sat in the image.',
    'Now self-attention lets every patch talk directly to every other patch, even on opposite corners of the photo. A special class token collects clues from the entire grid to make the final prediction.',
    'When pretrained on huge datasets like JFT-300M, Vision Transformer models shine. The largest variant, ViT-H/14, hit 88.55 percent top-one accuracy on ImageNet while requiring less training compute than strong convolutional baselines.',
    'The crossover curve tells the full story. On smaller datasets, convolutions still win thanks to their built-in spatial assumptions. Once pretraining scales past roughly one hundred million images, ViT pulls ahead decisively.',
  ],
  bert: [
    'Look at the sentence: I sat by the bank and watched the river. If you only read from left to right, the word bank could mean a financial building or a river edge. Toggle between left-only and bidirectional mode to see how seeing the word river resolves the ambiguity immediately.',
    'BERT trains by hiding random words with a mask token and guessing them from both sides at once. In this breakdown card, riverbank jumps to sixty-two percent probability while money drops near zero because the surrounding context locks down the meaning.',
    'To also understand relationships across sentences, BERT pairs two sentences separated by a special marker and asks a binary question: did sentence B originally follow sentence A? Click swap to watch the label flip.',
    'That single pretrained bidirectional encoder can then be reused for many tasks with minimal changes, such as locating the exact answer span inside a paragraph or classifying sentiment.',
    'On the GLUE language benchmark, BERT-Large achieved 80.5. Pretraining the foundation model was expensive, yet students and researchers can fine-tune those shared weights on a single GPU in minutes.',
  ],
  robot: [
    'How does a robot turn a simple English command like pick up the cup into real physical motion? RT-1 treats robot control like a sequence prediction problem, turning camera views and instructions into discrete action commands. Drag the control step slider to watch both the tabletop arm and dual camera feeds move in sync.',
    'Scale matters enormously in robotics. Researchers collected roughly one hundred thirty thousand demonstrations across a fleet of thirteen robots performing more than seven hundred everyday kitchen tasks.',
    'Sending raw high-resolution video straight into a Transformer would be too slow for real-time control. RT-1 uses TokenLearner to compress six recent camera frames into just forty-eight compact visual tokens steered by the language instruction.',
    'On every timestep, the Transformer outputs discrete bins representing arm movement, wrist rotation, and gripper state. As the arm approaches the red cup, notice the wrist camera filling with the object while the action token strip fills across the bottom.',
    'Generalization stays sensitive to visual shifts. Toggle between seen and novel backgrounds on slide one: success hit ninety-seven percent in familiar settings, seventy-six percent on unseen task combinations, and dropped to fifty-nine percent when the background changed.',
  ],
  rag: [
    'Think of standard language models like a closed-book exam: they have to memorize every fact inside their weights. Retrieval-Augmented Generation turns the test into an open-book exam by searching a document library before speaking.',
    'Researchers split Wikipedia into millions of short passages and indexed them as dense vectors. When a question arrives, the retriever embeds the query and pulls back the nearest matching passages in vector space.',
    'Those top retrieved passages are handed straight to the generator alongside the original question. That keeps answers grounded in real evidence that you can inspect, update, and verify without retraining the whole language model.',
    'Compare the two decoding strategies on the timeline. RAG-Sequence picks one document to guide the entire answer. RAG-Token can dynamically switch between retrieved documents from one word to the next.',
    'Even with retrieval, language models can occasionally answer from stale memory instead of the retrieved passage. Always check the linked source excerpt to verify every factual claim.',
  ],
  resnet: [
    'Deep neural networks hit a surprising wall before ResNet. Look at the red curve: a fifty-six-layer plain network actually made more errors than a shallower twenty-layer one, even on the training data itself.',
    'The fix is elegantly simple. Add a green identity shortcut that carries the input straight past the weight layers. Drag the correction slider F of x down to zero and watch the input pass through completely untouched.',
    'With that skip connection in place, layers no longer need to memorize how to copy their input. They only learn the residual correction needed to improve it. Toggle the skip path off and on to see the output jump.',
    'Residual shortcuts finally unlocked ultra-deep networks. Researchers successfully trained models fifty, one hundred one, and even one hundred fifty-two layers deep on ImageNet, steadily driving classification error down.',
    'Still, deeper models always need disciplined validation. On smaller datasets, pushing depth too far can reduce training error while hurting generalization on unseen test data.',
  ],
}

export function buildPdfNarration(paper, slide, slideIndex) {
  const scene = slide?.scene
  if (!scene) return slide?.caption || ''
  if (scene.type === 'schematic') {
    const names = (scene.nodes || []).map((n) => n.label).filter(Boolean)
    return `${slide.heading}. This diagram breaks the paper into ${names.length} connected stages: ${names.join(', then ')}. Click any node to read its exact sentence from page ${scene.page || 1}. ${slide.caption || ''}`
  }
  if (scene.type === 'figure') {
    return `Here is an original visual pulled directly from page ${scene.page || 1} of your uploaded PDF. ${scene.caption || ''} You can click the figure to zoom in and check every label in full context.`
  }
  if (scene.type === 'timeline') {
    const lanes = (scene.lanes || []).map((l) => l.label).join(', ')
    return `Let us trace how this paper flows from start to finish across ${lanes}. Click any phase lane to inspect the matching excerpt from the document.`
  }
  if (scene.type === 'bars') {
    const nums = (scene.bars || []).slice(0, 3).map((b) => `${b.display} for ${b.label}`).join('; ')
    return `These are concrete numbers pulled from the paper text: ${nums}. Click any bar to verify the surrounding sentence on its source page.`
  }
  if (scene.type === 'matrix') {
    return `${slide.heading}. This breakdown card links extracted claims and metrics directly back to their PDF page numbers. Click any row to read the full sentence.`
  }
  if (scene.type === 'compare') {
    return `Finally, weigh the strengths against the limitations. On the left are caveats or open questions; on the right is the paper's main reported finding. ${slide.caption || ''}`
  }
  return `Slide ${slideIndex + 1}. ${slide.heading}. ${slide.caption || ''}`
}

export function getNarrationScript(paper, slide, slideIndex) {
  const curated = CURATED_SCRIPTS[paper?.id]
  if (curated && curated[slideIndex]) return curated[slideIndex]
  if (paper?.private || slide?.scene) return buildPdfNarration(paper, slide, slideIndex)
  return `${slide?.heading || ''}. ${slide?.caption || ''}`
}
