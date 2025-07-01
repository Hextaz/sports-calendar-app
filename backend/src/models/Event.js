const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class Event extends Model {}

Event.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    title: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    date: {
        type: DataTypes.DATE,
        allowNull: false,
    },
    sportId: {
        type: DataTypes.INTEGER,
        references: {
            model: 'Sports',
            key: 'id',
        },
        allowNull: false,
    },
    championshipId: {
        type: DataTypes.INTEGER,
        references: {
            model: 'Championships',
            key: 'id',
        },
        allowNull: false,
    },
    teamId: {
        type: DataTypes.INTEGER,
        references: {
            model: 'Teams',
            key: 'id',
        },
        allowNull: false,
    },
    color: {
        type: DataTypes.STRING,
        allowNull: true,
    },
}, {
    sequelize,
    modelName: 'Event',
    tableName: 'events',
    timestamps: true,
});

module.exports = Event;