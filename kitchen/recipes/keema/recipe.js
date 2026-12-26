const RECIPE_DATA = `
title: "Ammi’s Keema"
subtitle: "قیمہ مٹر"
description: "A simple classic. Serve this with roti. Best setting for eating is probably cold with lukewarm roti, on a picnic at Niagara Falls."
image: "../../../assets/kitchen_sketch.png"

ingredients:
  - section: "Keema Base (قیمہ)"
    items:
      - name: ground_beef
        form: ground
        amount: 500
        unit: g
      - name: peas
        form: frozen
        amount: 1
        unit: cup
      - name: onion
        form: diced
        amount: 1
        unit: medium
      - name: tomato
        form: diced
        amount: 1
        unit: medium
      - name: water
        form: liquid
        amount: 1
        unit: cup

  - section: "Spices & Aromatics (مصالحہ جات)"
    items:
      - name: vegetable_oil
        form: liquid
        amount: "1/4"
        unit: cup
        note: "Neutral oil, vegetable preferred"
      - name: garlic
        form: paste
        amount: 1
        unit: tbsp
      - name: ginger
        form: paste
        amount: 2
        unit: tsp
      - name: coriander_powder
        form: powder
        amount: 1
        unit: tbsp
      - name: turmeric
        form: powder
        amount: 1
        unit: tsp
      - name: cumin_seeds
        form: whole
        amount: 2
        unit: tsp
      - name: salt
        form: powder
        amount: 2
        unit: tsp
        note: "Or to taste"
      - name: black_pepper
        form: powder
        amount: 2
        unit: tsp
      - name: kashmiri_chili
        form: powder
        amount: 2
        unit: tsp
      - name: green_chilli
        form: sliced
        amount: "3-4"
        note: "Indian green chillies, sliced lengthwise"

  - section: "Garnish (گارنش)"
    items:
      - name: cilantro
        form: chopped
        amount: 1
        unit: handful
        note: "Fresh coriander, chopped"

steps:
  - section: "Initial Simmer"
    image: "../../../assets/kitchen_sketch_step1.png"
    tools:
      - saucepan
    ingredients:
      - name: ground_beef
        form: ground
        amount: 500
        unit: g
      - name: onion
        form: diced
        amount: 1
        unit: medium
      - name: tomato
        form: diced
        amount: 1
        unit: medium
      - name: coriander_powder
        form: powder
        amount: 1
        unit: tbsp
      - name: turmeric
        form: powder
        amount: 1
        unit: tsp
      - name: cumin_seeds
        form: whole
        amount: 2
        unit: tsp
      - name: black_pepper
        form: powder
        amount: 2
        unit: tsp
      - name: salt
        form: powder
        amount: 2
        unit: tsp
      - name: garlic
        form: paste
        amount: 1
        unit: tbsp
      - name: ginger
        form: paste
        amount: 2
        unit: tsp
      - name: water
        form: liquid
        amount: 1
        unit: cup
    items:
      - "In a medium saucepan, add the ground beef, diced onions, diced tomato, coriander powder, turmeric, cumin seeds, black pepper powder, salt, garlic paste, and ginger paste along with 1 cup of water."
      - "Bring to a simmer over medium heat, cover with a lid, and cook for about 15 minutes."

  - section: "Bhunai (Sautéing)"
    image: "../../../assets/kitchen_sketch_step2.png"
    ingredients:
      - name: vegetable_oil
        form: liquid
        amount: "1/4"
        unit: cup
    items:
      - "Add the oil, increase the heat to medium, and sauté (bhunai) for about 10 minutes, stirring frequently to break down the mince."
      - "If the mixture gets too dry during cooking, splash in a little bit of water."

  - section: "Add Peas & Finish Cooking"
    image: "../../../assets/kitchen_sketch_step3.png"
    ingredients:
      - name: peas
        form: frozen
        amount: 1
        unit: cup
      - name: kashmiri_chili
        form: powder
        amount: 2
        unit: tsp
      - name: green_chilli
        form: sliced
        amount: "3-4"
    items:
      - "Transfer everything to a nonstick pan set over medium heat."
      - "Add the frozen peas, Kashmiri chili powder, and sliced green chilies."
      - "Stir and reduce until the curry reaches your desired consistency and the peas are tender."

  - section: "Garnish & Serve"
    image: "../../../assets/kitchen_sketch_step4.png"
    ingredients:
      - name: cilantro
        form: chopped
        amount: 1
        unit: handful
    items:
      - "Garnish with a generous handful of fresh chopped coriander."
`;
