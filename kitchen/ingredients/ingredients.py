"""Central catalog of kitchen ingredients, preparation forms, units, and tools."""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Unit:
    """Unit of measurement with English and Urdu labels."""

    key: str
    en: str
    ur: str


@dataclass(frozen=True)
class Ingredient:
    """An ingredient with English/Urdu names and per-form illustration paths."""

    key: str
    en: str
    ur: str
    forms: dict[str, str] = field(default_factory=dict)
    default_form: str = "whole"

    def resolve(self, form: str | None = None, amount: float | str | None = None, unit: str | None = None) -> dict:
        """Resolve an ingredient form, quantity, and bilingual captions."""
        chosen_form = form or self.default_form
        if self.forms and chosen_form not in self.forms:
            available = ", ".join(sorted(self.forms))
            raise ValueError(f"Unknown form '{chosen_form}' for '{self.key}'. Available: {available}")

        unit_obj = UNITS.get(unit) if unit else None
        return {
            "kind": "ingredient",
            "key": self.key,
            "form": chosen_form,
            "image": self.forms.get(chosen_form, ""),
            "amount": amount,
            "unit": unit,
            "en": self.en,
            "ur": self.ur,
            "unit_labels": {
                "en": unit_obj.en if unit_obj else (unit or ""),
                "ur": unit_obj.ur if unit_obj else (unit or ""),
            },
        }


@dataclass(frozen=True)
class Tool:
    """A cooking vessel or tool with English/Urdu names and optional illustration."""

    key: str
    en: str
    ur: str
    image: str = ""


UNITS: dict[str, Unit] = {
    "tsp": Unit("tsp", "tsp", "چائے کا چمچ"),
    "tbsp": Unit("tbsp", "tbsp", "کھانے کا چمچ"),
    "cup": Unit("cup", "cup", "کپ"),
    "cups": Unit("cups", "cups", "کپ"),
    "g": Unit("g", "g", "گرام"),
    "can": Unit("can", "can", "کین"),
    "handful": Unit("handful", "handful", "مٹھی بھر"),
    "cloves": Unit("cloves", "cloves", "جوے"),
    "medium": Unit("medium", "medium", "درمیانہ"),
    "piece": Unit("piece", "piece", "ٹکڑا"),
    "pinch": Unit("pinch", "pinch", "چٹکی"),
    "whole": Unit("whole", "whole", "ثابت"),
}


INGREDIENTS: dict[str, Ingredient] = {
    "garlic": Ingredient(
        key="garlic",
        en="Garlic",
        ur="لہسن",
        default_form="diced",
        forms={
            "whole": "../../ingredients/images/garlic/whole.png",
            "minced": "../../ingredients/images/garlic/minced.png",
            "diced": "../../ingredients/images/garlic/diced.png",
            "sliced": "../../ingredients/images/garlic/sliced.png",
            "paste": "../../ingredients/images/garlic/paste.png",
        },
    ),
    "onion": Ingredient(
        key="onion",
        en="Yellow Onion",
        ur="پیاز",
        default_form="chopped",
        forms={
            "whole": "../../ingredients/images/onion/whole.png",
            "sliced": "../../ingredients/images/onion/sliced.png",
            "chopped": "../../ingredients/images/onion/chopped.png",
            "diced": "../../ingredients/images/onion/diced.png",
            "paste": "../../ingredients/images/onion/paste.png",
        },
    ),
    "tomato": Ingredient(
        key="tomato",
        en="Tomato",
        ur="ٹماٹر",
        default_form="chopped",
        forms={
            "whole": "../../ingredients/images/tomato/whole.png",
            "chopped": "../../ingredients/images/tomato/chopped.png",
            "diced": "../../ingredients/images/tomato/diced.png",
        },
    ),
    "ginger": Ingredient(
        key="ginger",
        en="Ginger",
        ur="ادرک",
        default_form="paste",
        forms={
            "whole": "../../ingredients/images/ginger/whole.png",
            "minced": "../../ingredients/images/ginger/minced.png",
            "diced": "../../ingredients/images/ginger/diced.png",
            "paste": "../../ingredients/images/ginger/paste.png",
        },
    ),
    "toor_daal": Ingredient(
        key="toor_daal",
        en="Toor Daal",
        ur="تور دال",
        default_form="dry",
        forms={"dry": "../../ingredients/images/toor_daal/dry.png"},
    ),
    "chana_daal": Ingredient(
        key="chana_daal",
        en="Chana Daal",
        ur="چنا دال",
        default_form="dry",
        forms={"dry": "../../ingredients/images/chana_daal/dry.png"},
    ),
    "urad_daal": Ingredient(
        key="urad_daal",
        en="Urad Daal",
        ur="اڑد دال",
        default_form="dry",
        forms={"dry": "../../ingredients/images/urad_daal/dry.png"},
    ),
    "turmeric": Ingredient(
        key="turmeric",
        en="Turmeric",
        ur="ہلدی",
        default_form="powder",
        forms={"powder": "../../ingredients/images/turmeric/powder.png"},
    ),
    "coriander_powder": Ingredient(
        key="coriander_powder",
        en="Coriander Powder",
        ur="دھنیا پاؤڈر",
        default_form="powder",
        forms={"powder": "../../ingredients/images/coriander_powder/powder.png"},
    ),
    "green_chilli": Ingredient(
        key="green_chilli",
        en="Green Chilli",
        ur="ہری مرچ",
        default_form="sliced",
        forms={
            "whole": "../../ingredients/images/green_chilli/whole.png",
            "sliced": "../../ingredients/images/green_chilli/sliced.png",
            "paste": "../../ingredients/images/green_chilli/paste.png",
        },
    ),
    "olive_oil": Ingredient(
        key="olive_oil",
        en="Olive Oil",
        ur="زیتون کا تیل",
        default_form="liquid",
        forms={"liquid": "../../ingredients/images/olive_oil/liquid.png"},
    ),
    "water": Ingredient(
        key="water",
        en="Water",
        ur="پانی",
        default_form="liquid",
        forms={"liquid": "../../ingredients/images/water/liquid.png"},
    ),
    "salt": Ingredient(
        key="salt",
        en="Salt",
        ur="نمک",
        default_form="powder",
        forms={"powder": "../../ingredients/images/salt/powder.png"},
    ),
    "ghee": Ingredient(
        key="ghee",
        en="Ghee",
        ur="گھی",
        default_form="melted",
        forms={"melted": "../../ingredients/images/ghee/melted.png"},
    ),
    "cumin_seeds": Ingredient(
        key="cumin_seeds",
        en="Cumin Seeds",
        ur="زیرہ",
        default_form="whole",
        forms={"whole": "../../ingredients/images/cumin_seeds/whole.png"},
    ),
    "vinegar": Ingredient(
        key="vinegar",
        en="Vinegar",
        ur="سرکہ",
        default_form="liquid",
        forms={"liquid": "../../ingredients/images/vinegar/liquid.png"},
    ),
    "sugar": Ingredient(
        key="sugar",
        en="Sugar",
        ur="چینی",
        default_form="granulated",
        forms={"granulated": "../../ingredients/images/sugar/granulated.png"},
    ),
    "kashmiri_chili": Ingredient(
        key="kashmiri_chili",
        en="Kashmiri Chili",
        ur="کشمیری لال مرچ",
        default_form="powder",
        forms={"powder": "../../ingredients/images/kashmiri_chili/powder.png"},
    ),
    "lemon_juice": Ingredient(
        key="lemon_juice",
        en="Lemon Juice",
        ur="لیموں کا رس",
        default_form="liquid",
        forms={"liquid": "../../ingredients/images/lemon_juice/liquid.png"},
    ),
    "potato": Ingredient(
        key="potato",
        en="Potato",
        ur="آلو",
        default_form="diced",
        forms={"diced": "../../ingredients/images/potato/diced.png"},
    ),
    "rice": Ingredient(
        key="rice",
        en="Rice",
        ur="چاول",
        default_form="cooked",
        forms={"cooked": "../../ingredients/images/rice/cooked.png"},
    ),
    "cilantro": Ingredient(
        key="cilantro",
        en="Cilantro",
        ur="ہرا دھنیا",
        default_form="fresh",
        forms={
            "fresh": "../../ingredients/images/cilantro/fresh.png",
            "chopped": "../../ingredients/images/cilantro/chopped.png",
        },
    ),
    "mint": Ingredient(
        key="mint",
        en="Mint",
        ur="پودینہ",
        default_form="fresh",
        forms={"fresh": "../../ingredients/images/mint/fresh.png"},
    ),
    "cashews": Ingredient(
        key="cashews",
        en="Cashews",
        ur="کاجو",
        default_form="whole",
        forms={"whole": "../../ingredients/images/cashews/whole.png"},
    ),
    "pistachio": Ingredient(
        key="pistachio",
        en="Pistachio",
        ur="پستہ",
        default_form="whole",
        forms={"whole": "../../ingredients/images/pistachio/whole.png"},
    ),
    "gram_flour": Ingredient(
        key="gram_flour",
        en="Gram Flour",
        ur="بیسن",
        default_form="powder",
        forms={"powder": "../../ingredients/images/gram_flour/powder.png"},
    ),
    "flour": Ingredient(
        key="flour",
        en="Flour",
        ur="آٹا",
        default_form="powder",
        forms={"powder": "../../ingredients/images/flour/powder.png"},
    ),
    "naan": Ingredient(
        key="naan",
        en="Naan",
        ur="نان",
        default_form="whole",
        forms={"whole": "../../ingredients/images/naan/whole.png"},
    ),
    "roti": Ingredient(
        key="roti",
        en="Roti",
        ur="روٹی",
        default_form="whole",
        forms={"whole": "../../ingredients/images/roti/whole.png"},
    ),
    "cloves": Ingredient(
        key="cloves",
        en="Cloves",
        ur="لونگ",
        default_form="whole",
        forms={"whole": "../../ingredients/images/cloves/whole.png"},
    ),
    "star_anise": Ingredient(
        key="star_anise",
        en="Star Anise",
        ur="بادیان کا پھول",
        default_form="whole",
        forms={"whole": "../../ingredients/images/star_anise/whole.png"},
    ),
    "dried_red_chilli": Ingredient(
        key="dried_red_chilli",
        en="Dried Red Chillies",
        ur="ثابت لال مرچ",
        default_form="whole",
        forms={"whole": "../../ingredients/images/dried_red_chilli/whole.png"},
    ),
    "coriander_seeds": Ingredient(
        key="coriander_seeds",
        en="Coriander Seeds",
        ur="ثابت دھنیا",
        default_form="whole",
        forms={"whole": "../../ingredients/images/coriander_seeds/whole.png"},
    ),
    "daliya": Ingredient(
        key="daliya",
        en="Daliya",
        ur="دلیہ",
        default_form="dry",
        forms={"dry": "../../ingredients/images/daliya/dry.png"},
    ),
    "black_pepper": Ingredient(
        key="black_pepper",
        en="Black Pepper",
        ur="کالی مرچ",
        default_form="powder",
        forms={
            "powder": "../../ingredients/images/black_pepper/powder.png",
            "whole": "../../ingredients/images/black_pepper/whole.png",
        },
    ),
    "veal_lamb": Ingredient(
        key="veal_lamb",
        en="Veal or Lamb",
        ur="بچھڑے یا بکرے کا گوشت",
        default_form="cubed",
        forms={"cubed": "../../ingredients/images/veal_lamb/cubed.png"},
    ),
    "vegetable_oil": Ingredient(
        key="vegetable_oil",
        en="Vegetable Oil",
        ur="تیل",
        default_form="liquid",
        forms={"liquid": "../../ingredients/images/vegetable_oil/liquid.png"},
    ),
    "curry_leaves": Ingredient(
        key="curry_leaves",
        en="Curry Leaves",
        ur="کڑی پتہ",
        default_form="fresh",
        forms={
            "fresh": "../../ingredients/images/curry_leaves/fresh.png",
            "dry": "../../ingredients/images/curry_leaves/dry.png",
        },
    ),
    "coconut_milk": Ingredient(
        key="coconut_milk",
        en="Coconut Milk",
        ur="ناریل کا دودھ",
        default_form="liquid",
        forms={"liquid": "../../ingredients/images/coconut_milk/liquid.png"},
    ),
    "yogurt": Ingredient(
        key="yogurt",
        en="Yogurt",
        ur="دہی",
        default_form="plain",
        forms={"plain": "../../ingredients/images/yogurt/plain.png"},
    ),
    "ground_beef": Ingredient(
        key="ground_beef",
        en="Ground Beef",
        ur="گائے کا قیمہ",
        default_form="ground",
        forms={"ground": "../../ingredients/images/ground_beef/ground.png"},
    ),
    "peas": Ingredient(
        key="peas",
        en="Peas",
        ur="مٹر",
        default_form="frozen",
        forms={
            "frozen": "../../ingredients/images/peas/frozen.png",
            "fresh": "../../ingredients/images/peas/fresh.png",
        },
    ),
}


TOOLS: dict[str, Tool] = {
    "pressure_cooker": Tool(
        key="pressure_cooker",
        en="Pressure Cooker",
        ur="پریشر ککر",
        image="../../ingredients/images/tools/pressure_cooker.png",
    ),
    "saucepan": Tool(
        key="saucepan",
        en="Small Saucepan",
        ur="سوس پین",
        image="../../ingredients/images/tools/saucepan.png",
    ),
    "tadka_pan": Tool(
        key="tadka_pan",
        en="Tadka Pan",
        ur="تڑکا پین",
        image="../../ingredients/images/tools/tadka_pan.png",
    ),
    "karahi": Tool(
        key="karahi",
        en="Karahi",
        ur="کڑاہی",
        image="../../ingredients/images/tools/karahi.png",
    ),
    "kafgir": Tool(
        key="kafgir",
        en="Kafgir",
        ur="کفگیر",
        image="../../ingredients/images/tools/kafgir.png",
    ),
    "mortar_and_pestle": Tool(
        key="mortar_and_pestle",
        en="Mortar and Pestle",
        ur="ہاون دستہ",
        image="../../ingredients/images/tools/mortar_and_pestle.png",
    ),
    "blender": Tool(
        key="blender",
        en="Blender",
        ur="بلینڈر",
        image="../../ingredients/images/tools/blender.png",
    ),
    "hand_blender": Tool(
        key="hand_blender",
        en="Hand Blender",
        ur="ہینڈ بلینڈر",
        image="../../ingredients/images/tools/hand_blender.png",
    ),
    "bowl": Tool(
        key="bowl",
        en="Mixing Bowl",
        ur="پیالہ",
    ),
}
