const RECIPE_DATA = `
title: "Cari (Chawal)"
subtitle: "کاری (چاول)"
description: "A coconut and anees dish that my brother and I would inhale as kids. The curry leaves add a very nice aroma that for me was emblematic of this dish."
image: "../../../assets/kitchen_sketch.png"

ingredients:
  - section: "Paste"
    items:
      - name: cloves
        form: whole
        amount: 3
      - name: star_anise
        form: whole
        amount: 3
      - name: dried_red_chilli
        form: whole
        amount: "4-6"
      - name: coriander_seeds
        form: whole
        amount: 1
        unit: tbsp
      - name: cumin_seeds
        form: whole
        amount: "1/2"
        unit: tsp
      - name: daliya
        form: dry
        amount: 3
        unit: tbsp
      - name: cashews
        form: whole
        amount: "10-15"
      - name: black_pepper
        form: powder
        amount: 1
        unit: tsp
  - section: "Meat"
    items:
      - name: veal_lamb
        form: cubed
        amount: 500
        unit: g
      - name: garlic
        form: paste
        amount: 6
        unit: cloves
        note: "Smashed to a paste"
      - name: ginger
        form: paste
        amount: 2
        unit: tbsp
      - name: water
        form: liquid
        amount: 2
        unit: cups
        note: "To cover meat, plus a splash for the paste and simmering"
      - name: salt
        form: powder
        amount: to taste
  - section: "Frying and bhooning"
    items:
      - name: vegetable_oil
        form: liquid
        amount: "1/2"
        unit: cup
      - name: curry_leaves
        form: fresh
        amount: "6-7"
        note: "Dry or fresh, fresh preferred"
      - name: coconut_milk
        form: liquid
        amount: "1/2"
        unit: can

steps:
  - section: "Prepare the meat and broth"
    image: "../../../assets/kitchen_sketch_step1.png"
    ingredients:
      - name: veal_lamb
        form: cubed
        amount: 500
        unit: g
      - name: garlic
        form: paste
        amount: 6
        unit: cloves
      - name: ginger
        form: paste
        amount: 2
        unit: tbsp
      - name: water
        form: liquid
        amount: 2
        unit: cups
    items:
      - Add the meat to a pot and add just enough water to cover meat (about 2 cups).
      - Add ginger and garlic to pot, cover, and boil for 20-25 minutes, or until meat is tender.
      - Once meat is semi-tender, set pot aside. You will use the broth later.
  - section: "Make the paste"
    image: "../../../assets/kitchen_sketch_step2.png"
    ingredients:
      - name: cloves
        form: whole
        amount: 3
      - name: star_anise
        form: whole
        amount: 3
      - name: dried_red_chilli
        form: whole
        amount: "4-6"
      - name: coriander_seeds
        form: whole
        amount: 1
        unit: tbsp
      - name: cumin_seeds
        form: whole
        amount: "1/2"
        unit: tsp
      - name: daliya
        form: dry
        amount: 3
        unit: tbsp
      - name: cashews
        form: whole
        amount: "10-15"
      - name: black_pepper
        form: powder
        amount: 1
        unit: tsp
      - name: vegetable_oil
        form: liquid
        amount: "1/2"
        unit: cup
      - name: curry_leaves
        form: fresh
        amount: "6-7"
    items:
      - Blend all of the ingredients into a powder.
      - Add enough water to make a paste.
      - In a separate pot, add vegetable oil and set to medium heat.
      - Once oil is hot, add curry leaves and fry for 30 seconds to a minute.
      - Then add the paste, and fry for a couple of minutes.
  - section: "Bhoon and simmer"
    image: "../../../assets/kitchen_sketch_step4.png"
    ingredients:
      - name: coconut_milk
        form: liquid
        amount: "1/2"
        unit: can
      - name: salt
        form: powder
        amount: to taste
    items:
      - Take just the meat from the pot (don’t throw out the broth!) and add to the paste that is being fried. Add a few cubes at a time.
      - Once all the meat has been added, toss for a few minutes. Then start adding the broth, just a 1/4 cup or so at a time, you don’t want to dilute the mixture too much.
      - After you’ve added all the broth, add the coconut milk.
      - Add water to get desired consistency. Cover and let simmer for 20-25 minutes.
  - section: "Serve"
    items:
      - Serve with rice.
`;
