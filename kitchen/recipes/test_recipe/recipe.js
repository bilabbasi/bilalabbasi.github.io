const RECIPE_DATA = `
title: "Test Tarka Aloo"
subtitle: "ٹیسٹ تڑکا آلو"
description: "A 4-step stress-test recipe using only real hand-drawn ingredient and tool PNGs across repeated forms and quantities."
image: "assets/kitchen_sketch.png"

ingredients:
  - section: "Main Base (بنیاد)"
    items:
      - name: potato
        form: diced
        amount: 2
        unit: medium
      - name: tomato
        form: chopped
        amount: 2
        unit: medium
      - name: green_chilli
        form: paste
        amount: 2
        unit: tsp
        note: "Split across steps (1.5 tsp simmer, 0.5 tsp finish)"
  - section: "Aromatics & Tarka (مصالحہ اور تڑکا)"
    items:
      - name: onion
        form: sliced
        amount: "1/2"
        unit: medium
      - name: onion
        form: diced
        amount: "1/2"
        unit: medium
      - name: garlic
        form: paste
        amount: 2
        unit: tsp
      - name: garlic
        form: diced
        amount: 4
        unit: cloves
      - name: garlic
        form: sliced
        amount: 2
        unit: cloves
      - name: ginger
        form: paste
        amount: 1
        unit: tsp
      - name: ginger
        form: diced
        amount: 1
        unit: piece
      - name: green_chilli
        form: sliced
        amount: 3
        note: "Split across steps (2 in base, 1 to finish)"

steps:
  - section: "Simmer Potatoes & Masala"
    ingredients:
      - name: potato
        form: diced
        amount: 2
        unit: medium
      - name: tomato
        form: chopped
        amount: 2
        unit: medium
      - name: green_chilli
        form: paste
        amount: 1.5
        unit: tsp
    tools:
      - pressure_cooker
    items:
      - "Combine the diced potatoes, chopped tomatoes, and 1.5 tsp green chilli paste in the pressure cooker until tender."

  - section: "Build the Karahi Base"
    ingredients:
      - name: onion
        form: sliced
        amount: 0.5
        unit: medium
      - name: garlic
        form: paste
        amount: 2
        unit: tsp
      - name: ginger
        form: paste
        amount: 1
        unit: tsp
      - name: green_chilli
        form: sliced
        amount: 2
        unit: whole
    tools:
      - karahi
    items:
      - "In the karahi, sauté the sliced onion with garlic paste, ginger paste, and 2 sliced green chillies until fragrant."

  - section: "Temper the Tarka"
    ingredients:
      - name: onion
        form: diced
        amount: 0.5
        unit: medium
      - name: garlic
        form: diced
        amount: 4
        unit: cloves
      - name: ginger
        form: diced
        amount: 1
        unit: piece
    tools:
      - tadka_pan
    items:
      - "In the tadka pan, sizzle diced onion, diced garlic, and diced ginger until golden brown."

  - section: "Crisp Garlic Finish"
    ingredients:
      - name: garlic
        form: sliced
        amount: 2
        unit: cloves
      - name: green_chilli
        form: sliced
        amount: 1
        unit: whole
      - name: green_chilli
        form: paste
        amount: 0.5
        unit: tsp
    tools:
      - karahi
    items:
      - "Return everything to the karahi and finish with crisp sliced garlic, the remaining sliced green chilli, and the remaining green chilli paste."
`;
