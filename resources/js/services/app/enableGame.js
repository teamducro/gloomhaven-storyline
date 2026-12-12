import deviceSettings from "../DeviceSettings";
import {announceEnabledGames, enabledGamesMap} from "./getEnabledGames";

export default function enableGame(game) {
    const enabled = {...enabledGamesMap(), [game]: true};
    deviceSettings.gamesEnabled.set(enabled);

    return announceEnabledGames(enabled);
}
