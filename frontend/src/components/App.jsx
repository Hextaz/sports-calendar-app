import React from 'react';
import { BrowserRouter as Router, Route, Switch } from 'react-router-dom';
import Header from './Layout/Header';
import Sidebar from './Layout/Sidebar';
import Footer from './Layout/Footer';
import CalendarView from './Calendar/CalendarView';
import EventDetails from './Calendar/EventDetails';
import SportSelector from './Filters/SportSelector';
import ChampionshipSelector from './Filters/ChampionshipSelector';
import TeamSelector from './Filters/TeamSelector';
import ExportOptions from './Sync/ExportOptions';
import CalendarSync from './Sync/CalendarSync';
import { CalendarProvider } from '../context/CalendarContext';
import { AuthProvider } from '../context/AuthContext';
import './App.css';

const App = () => {
    return (
        <AuthProvider>
            <CalendarProvider>
                <Router>
                    <Header />
                    <Sidebar />
                    <main>
                        <Switch>
                            <Route path="/" exact component={CalendarView} />
                            <Route path="/event/:id" component={EventDetails} />
                            <Route path="/export" component={ExportOptions} />
                            <Route path="/sync" component={CalendarSync} />
                        </Switch>
                    </main>
                    <Footer />
                </Router>
            </CalendarProvider>
        </AuthProvider>
    );
};

export default App;