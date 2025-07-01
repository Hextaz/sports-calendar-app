const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class Sport extends Model {}

Sport.init({
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    color: {
        type: DataTypes.STRING,
        allowNull: false,
    },
    championship: {
        type: DataTypes.STRING,
        allowNull: true,
    },
}, {
    sequelize,
    modelName: 'Sport',
    tableName: 'sports',
    timestamps: true,
});

module.exports = Sport;