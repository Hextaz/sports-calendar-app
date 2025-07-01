import React from 'react';
import { Link } from 'react-router-dom';
import './Sidebar.css';

const Sidebar = () => {
    return (
        <div className="sidebar">
            <h2>Sports Calendar</h2>
            <nav>
                <ul>
                    <li>
                        <Link to="/">Home</Link>
                    </li>
                    <li>
                        <Link to="/calendar">Calendar</Link>
                    </li>
                    <li>
                        <Link to="/export">Export Options</Link>
                    </li>
                    <li>
                        <Link to="/sync">Calendar Sync</Link>
                    </li>
                    <li>
                        <Link to="/filters">Filters</Link>
                    </li>
                </ul>
            </nav>
        </div>
    );
};

export default Sidebar;