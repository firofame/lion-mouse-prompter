import "./style.css";
import { progress } from "./state.ts";
import { initBasket, openBasket } from "./ui/basket.ts";
import { initMap, openLevelSheet, openMap } from "./ui/map.ts";
import { go } from "./ui/nav.ts";
import { initPlay, leavePlay, openPlay } from "./ui/play.ts";
import { initPractice, openPractice, pause } from "./ui/practice.ts";
import { closeModal } from "./ui/result.ts";

go.map = () => {
	closeModal();
	leavePlay();
	pause();
	openMap();
};
go.levelSheet = (i) => {
	go.map();
	openLevelSheet(i);
};
go.play = (i, s) => {
	pause();
	openPlay(i, s);
};
go.practice = (i) => {
	leavePlay();
	openPractice(i);
};
go.basket = () => openBasket();

document.documentElement.style.setProperty("--fs", progress.settings.size + "px");
initMap();
initPlay();
initPractice();
initBasket();
openMap();
