import ReactDOM from "react-dom/client";
import AppRouter from "./components/AppRouter";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error('index.html has no element with id "root" to mount the app');
}

ReactDOM.createRoot(rootElement).render(<AppRouter />);
