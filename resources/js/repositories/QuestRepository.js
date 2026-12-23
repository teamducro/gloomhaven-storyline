import Quest from "../models/Quest";
import GameData from "../services/GameData";

export default class QuestRepository {
    gameData = new GameData();

    fetch(game) {
        return collect(this.gameData.quests(game)).map((quest) => {
            return new Quest(quest);
        });
    }
}
