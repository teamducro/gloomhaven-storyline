import GameData from "../services/GameData";
import ModifierCard from "../models/ModifierCard";

export default class AttackModifierRepository {
    gameData = new GameData();

    get(character, playerNumber = 1) {
        const baseCards = this.gameData.attackModifierDeck().base
            .map(code => {
                const path = 'p'+playerNumber;
                return new ModifierCard({code, path});
            })

        const characterCards = (this.gameData.attackModifierDeck()[character.id] || [])
            .map(code => {
                const path = character.id;
                return new ModifierCard({code, path});
            })

        return collect(baseCards.concat(characterCards)).keyBy('code');
    }

    getTownGuardModifiers() {
        const cards = (this.gameData.attackModifierDeck()["town-guard"] || [])
            .map(code => {
                const path = "town-guard";
                return new ModifierCard({code, path});
            })

        return collect(cards).keyBy('code');
    }
}
