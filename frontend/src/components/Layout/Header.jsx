import React from 'react';
import './Header.css';

const Header = () => {
    return (
        <header className="header">
            <h1>Sports Calendar</h1>
            <nav>
                <ul>
                    <li><a href="/">Home</a></li>
                    <li><a href="/calendar">Calendar</a></li>
                    <li><a href="/sync">Sync</a></li>
                </ul>
            </nav>
        </header>
    );
};

export default Header;