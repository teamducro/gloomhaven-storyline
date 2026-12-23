class ModifierCard {

    constructor(data) {
        this._code = data.code;
        this.type = data.type;
        this.effects = data.effects || [];
        this.rolling = data.rolling || false;
        this.count = data.count || 0;
        this.path = data.path.toLowerCase(); // p1 / br / etc
        this.label = data.label || null; // Text for perk cards without an image (gh2)
    }

    // Turns the perks' card data into ModifierCards, in place.
    static convertPerks(perks, path) {
        return perks.map((perk) => {
            perk.cards = perk.cards?.map((card) => {
                if (card instanceof ModifierCard) {
                    return card;
                }

                return new ModifierCard({
                    path,
                    count: card.count,
                    ...card.attackModifier
                })
            });

            return perk;
        });
    }

    get code() {
        if (this._code) {
            return this._code;
        }

        let code = this.type;
        this.effects.forEach(effect => {
            if (['element', 'condition', 'resource'].includes(effect.type)) {
                code += '_' + effect.value;
            } else {
                code += '_' + effect.type + effect.value;
            }
        })

        if (this.rolling) {
            code += '_rolling';
        }

        return code;
    }

    get image() {
        return '/img/attack-modifiers/' + this.path + '/' + this.code + '.jpg';
    }
}

export default ModifierCard;
