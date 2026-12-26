const RECIPE_DATA = `
title: "Dahi ka Bhagar"
subtitle: "دہی کا بگھار"
description: "Simple dish that highlights the flavour of turmeric and golden onions."
image: "../../../assets/kitchen_sketch.png"

ingredients:
  - section: "Dahi (دہی)"
    items:
      - name: yogurt
        form: plain
        amount: "3/4"
        unit: cup
      - name: water
        form: liquid
        amount: "3/4"
        unit: cup
        note: "Adjust to how runny you want the dahi"
      - name: salt
        form: powder
        amount: to taste
  - section: "Tarka (تڑکا)"
    items:
      - name: vegetable_oil
        form: liquid
        amount: "1/4"
        unit: cup
      - name: onion
        form: diced
        amount: "1/2"
        unit: medium
      - name: cumin_seeds
        form: whole
        amount: 1
        unit: tbsp
      - name: green_chilli
        form: sliced
        amount: "5-6"
        note: "Slit down the middle"
      - name: turmeric
        form: powder
        amount: "1/2"
        unit: tsp

steps:
  - section: "Make the dahi mixture"
    image: "../../../assets/kitchen_sketch_step1.png"
    tools:
      - bowl
    ingredients:
      - name: yogurt
        form: plain
        amount: "3/4"
        unit: cup
      - name: water
        form: liquid
        amount: "3/4"
        unit: cup
      - name: salt
        form: powder
        amount: to taste
    items:
      - "In a small bowl add the yogurt and a similar amount of water (depending on how runny you want it). Salt to taste."
  - section: "Prepare the Tarka"
    image: "../../../assets/kitchen_sketch_step4.png"
    ingredients:
      - name: vegetable_oil
        form: liquid
        amount: "1/4"
        unit: cup
      - name: onion
        form: diced
        amount: "1/2"
        unit: medium
      - name: green_chilli
        form: sliced
        amount: "5-6"
      - name: cumin_seeds
        form: whole
        amount: 1
        unit: tbsp
      - name: turmeric
        form: powder
        amount: "1/2"
        unit: tsp
    items:
      - "In a separate pan, add the oil and place over a medium heat."
      - "Once the oil is hot, add the onions. Fry until the onions are tender."
      - "Add the green chillies. Fry for about a minute."
      - "Add the cumin seeds and fry for about 30 seconds."
      - "Finally, add the turmeric right at the end. Fry no more than 30 seconds, lest the turmeric burn."
      - "Then turn off the heat. Immediately pour the hot oil mixture over the yogurt. Mix well."
  - section: "Serve"
    items:
      - "Serve with kichdi."
`;
