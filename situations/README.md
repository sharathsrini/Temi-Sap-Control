Each file is a short story that the Kotlin app logic and the browser page must answer in exactly the same way.

```
names lobby desk = Lobby          SAP's name = the robot's name
places Lobby, Kitchen             what the robot has on its map
fetch 1 MOVE lobby desk PENDING; 2 MOVE Kitchen PENDING
> say New order. Going to Lobby.  what must happen, line by line
> go Lobby
robot Lobby complete              the robot reports
offline                           SAP does not answer
restart                           the app is closed and opened again
```
