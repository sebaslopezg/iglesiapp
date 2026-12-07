import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ProjectorView } from "./components/ProjectorView";
import "./index.css";

const isProjectorWindow =
  new URLSearchParams(window.location.search).get("mode") === "projector";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isProjectorWindow ? <ProjectorView /> : <App />}
  </React.StrictMode>
);
