import { Inbox } from "./pages/Inbox";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { UploadPage } from "./pages/UploadPage";
import { ConfigurePage } from "./pages/ConfigurePage";
import { EditPage } from "./pages/EditPage";
import { PublicPage } from "./pages/PublicPage";
import { Dashboard } from "./pages/Dashboard";
import { StaffHome, PasswordGate } from "./components/PasswordGate";
import "./styles.css";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PasswordGate />}>
          {["/", "/proposals", "/customers"].map((path) => (
            <Route
              key={path}
              path={path}
              element={
                <StaffHome>
                  <Dashboard />
                </StaffHome>
              }
            />
          ))}
          <Route
            path="/requests"
            element={
              <StaffHome>
                <Inbox />
              </StaffHome>
            }
          />
          <Route path="/new" element={<UploadPage />} />
          <Route path="/configure" element={<ConfigurePage />} />
          <Route path="/edit" element={<EditPage />} />
        </Route>
        <Route path="/r/:slug" element={<PublicPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
import "./portal.css";
