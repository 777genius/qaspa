// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'pool_stats.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$PoolStats {

 double get hashrate; int get connectedMiners; int get activeWorkers; int get blocksFound; int get blocksConfirmed; String get totalPaid; int get sharesAccepted; int get sharesRejected; String? get currentDaaScore; bool get nodeConnected; bool get nodeSynced; int get uptime;
/// Create a copy of PoolStats
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$PoolStatsCopyWith<PoolStats> get copyWith => _$PoolStatsCopyWithImpl<PoolStats>(this as PoolStats, _$identity);

  /// Serializes this PoolStats to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is PoolStats&&(identical(other.hashrate, hashrate) || other.hashrate == hashrate)&&(identical(other.connectedMiners, connectedMiners) || other.connectedMiners == connectedMiners)&&(identical(other.activeWorkers, activeWorkers) || other.activeWorkers == activeWorkers)&&(identical(other.blocksFound, blocksFound) || other.blocksFound == blocksFound)&&(identical(other.blocksConfirmed, blocksConfirmed) || other.blocksConfirmed == blocksConfirmed)&&(identical(other.totalPaid, totalPaid) || other.totalPaid == totalPaid)&&(identical(other.sharesAccepted, sharesAccepted) || other.sharesAccepted == sharesAccepted)&&(identical(other.sharesRejected, sharesRejected) || other.sharesRejected == sharesRejected)&&(identical(other.currentDaaScore, currentDaaScore) || other.currentDaaScore == currentDaaScore)&&(identical(other.nodeConnected, nodeConnected) || other.nodeConnected == nodeConnected)&&(identical(other.nodeSynced, nodeSynced) || other.nodeSynced == nodeSynced)&&(identical(other.uptime, uptime) || other.uptime == uptime));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,hashrate,connectedMiners,activeWorkers,blocksFound,blocksConfirmed,totalPaid,sharesAccepted,sharesRejected,currentDaaScore,nodeConnected,nodeSynced,uptime);

@override
String toString() {
  return 'PoolStats(hashrate: $hashrate, connectedMiners: $connectedMiners, activeWorkers: $activeWorkers, blocksFound: $blocksFound, blocksConfirmed: $blocksConfirmed, totalPaid: $totalPaid, sharesAccepted: $sharesAccepted, sharesRejected: $sharesRejected, currentDaaScore: $currentDaaScore, nodeConnected: $nodeConnected, nodeSynced: $nodeSynced, uptime: $uptime)';
}


}

/// @nodoc
abstract mixin class $PoolStatsCopyWith<$Res>  {
  factory $PoolStatsCopyWith(PoolStats value, $Res Function(PoolStats) _then) = _$PoolStatsCopyWithImpl;
@useResult
$Res call({
 double hashrate, int connectedMiners, int activeWorkers, int blocksFound, int blocksConfirmed, String totalPaid, int sharesAccepted, int sharesRejected, String? currentDaaScore, bool nodeConnected, bool nodeSynced, int uptime
});




}
/// @nodoc
class _$PoolStatsCopyWithImpl<$Res>
    implements $PoolStatsCopyWith<$Res> {
  _$PoolStatsCopyWithImpl(this._self, this._then);

  final PoolStats _self;
  final $Res Function(PoolStats) _then;

/// Create a copy of PoolStats
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? hashrate = null,Object? connectedMiners = null,Object? activeWorkers = null,Object? blocksFound = null,Object? blocksConfirmed = null,Object? totalPaid = null,Object? sharesAccepted = null,Object? sharesRejected = null,Object? currentDaaScore = freezed,Object? nodeConnected = null,Object? nodeSynced = null,Object? uptime = null,}) {
  return _then(_self.copyWith(
hashrate: null == hashrate ? _self.hashrate : hashrate // ignore: cast_nullable_to_non_nullable
as double,connectedMiners: null == connectedMiners ? _self.connectedMiners : connectedMiners // ignore: cast_nullable_to_non_nullable
as int,activeWorkers: null == activeWorkers ? _self.activeWorkers : activeWorkers // ignore: cast_nullable_to_non_nullable
as int,blocksFound: null == blocksFound ? _self.blocksFound : blocksFound // ignore: cast_nullable_to_non_nullable
as int,blocksConfirmed: null == blocksConfirmed ? _self.blocksConfirmed : blocksConfirmed // ignore: cast_nullable_to_non_nullable
as int,totalPaid: null == totalPaid ? _self.totalPaid : totalPaid // ignore: cast_nullable_to_non_nullable
as String,sharesAccepted: null == sharesAccepted ? _self.sharesAccepted : sharesAccepted // ignore: cast_nullable_to_non_nullable
as int,sharesRejected: null == sharesRejected ? _self.sharesRejected : sharesRejected // ignore: cast_nullable_to_non_nullable
as int,currentDaaScore: freezed == currentDaaScore ? _self.currentDaaScore : currentDaaScore // ignore: cast_nullable_to_non_nullable
as String?,nodeConnected: null == nodeConnected ? _self.nodeConnected : nodeConnected // ignore: cast_nullable_to_non_nullable
as bool,nodeSynced: null == nodeSynced ? _self.nodeSynced : nodeSynced // ignore: cast_nullable_to_non_nullable
as bool,uptime: null == uptime ? _self.uptime : uptime // ignore: cast_nullable_to_non_nullable
as int,
  ));
}

}


/// Adds pattern-matching-related methods to [PoolStats].
extension PoolStatsPatterns on PoolStats {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _PoolStats value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _PoolStats() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _PoolStats value)  $default,){
final _that = this;
switch (_that) {
case _PoolStats():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _PoolStats value)?  $default,){
final _that = this;
switch (_that) {
case _PoolStats() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( double hashrate,  int connectedMiners,  int activeWorkers,  int blocksFound,  int blocksConfirmed,  String totalPaid,  int sharesAccepted,  int sharesRejected,  String? currentDaaScore,  bool nodeConnected,  bool nodeSynced,  int uptime)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _PoolStats() when $default != null:
return $default(_that.hashrate,_that.connectedMiners,_that.activeWorkers,_that.blocksFound,_that.blocksConfirmed,_that.totalPaid,_that.sharesAccepted,_that.sharesRejected,_that.currentDaaScore,_that.nodeConnected,_that.nodeSynced,_that.uptime);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( double hashrate,  int connectedMiners,  int activeWorkers,  int blocksFound,  int blocksConfirmed,  String totalPaid,  int sharesAccepted,  int sharesRejected,  String? currentDaaScore,  bool nodeConnected,  bool nodeSynced,  int uptime)  $default,) {final _that = this;
switch (_that) {
case _PoolStats():
return $default(_that.hashrate,_that.connectedMiners,_that.activeWorkers,_that.blocksFound,_that.blocksConfirmed,_that.totalPaid,_that.sharesAccepted,_that.sharesRejected,_that.currentDaaScore,_that.nodeConnected,_that.nodeSynced,_that.uptime);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( double hashrate,  int connectedMiners,  int activeWorkers,  int blocksFound,  int blocksConfirmed,  String totalPaid,  int sharesAccepted,  int sharesRejected,  String? currentDaaScore,  bool nodeConnected,  bool nodeSynced,  int uptime)?  $default,) {final _that = this;
switch (_that) {
case _PoolStats() when $default != null:
return $default(_that.hashrate,_that.connectedMiners,_that.activeWorkers,_that.blocksFound,_that.blocksConfirmed,_that.totalPaid,_that.sharesAccepted,_that.sharesRejected,_that.currentDaaScore,_that.nodeConnected,_that.nodeSynced,_that.uptime);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _PoolStats extends PoolStats {
  const _PoolStats({required this.hashrate, required this.connectedMiners, required this.activeWorkers, required this.blocksFound, required this.blocksConfirmed, required this.totalPaid, required this.sharesAccepted, required this.sharesRejected, this.currentDaaScore, required this.nodeConnected, required this.nodeSynced, required this.uptime}): super._();
  factory _PoolStats.fromJson(Map<String, dynamic> json) => _$PoolStatsFromJson(json);

@override final  double hashrate;
@override final  int connectedMiners;
@override final  int activeWorkers;
@override final  int blocksFound;
@override final  int blocksConfirmed;
@override final  String totalPaid;
@override final  int sharesAccepted;
@override final  int sharesRejected;
@override final  String? currentDaaScore;
@override final  bool nodeConnected;
@override final  bool nodeSynced;
@override final  int uptime;

/// Create a copy of PoolStats
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$PoolStatsCopyWith<_PoolStats> get copyWith => __$PoolStatsCopyWithImpl<_PoolStats>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$PoolStatsToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _PoolStats&&(identical(other.hashrate, hashrate) || other.hashrate == hashrate)&&(identical(other.connectedMiners, connectedMiners) || other.connectedMiners == connectedMiners)&&(identical(other.activeWorkers, activeWorkers) || other.activeWorkers == activeWorkers)&&(identical(other.blocksFound, blocksFound) || other.blocksFound == blocksFound)&&(identical(other.blocksConfirmed, blocksConfirmed) || other.blocksConfirmed == blocksConfirmed)&&(identical(other.totalPaid, totalPaid) || other.totalPaid == totalPaid)&&(identical(other.sharesAccepted, sharesAccepted) || other.sharesAccepted == sharesAccepted)&&(identical(other.sharesRejected, sharesRejected) || other.sharesRejected == sharesRejected)&&(identical(other.currentDaaScore, currentDaaScore) || other.currentDaaScore == currentDaaScore)&&(identical(other.nodeConnected, nodeConnected) || other.nodeConnected == nodeConnected)&&(identical(other.nodeSynced, nodeSynced) || other.nodeSynced == nodeSynced)&&(identical(other.uptime, uptime) || other.uptime == uptime));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,hashrate,connectedMiners,activeWorkers,blocksFound,blocksConfirmed,totalPaid,sharesAccepted,sharesRejected,currentDaaScore,nodeConnected,nodeSynced,uptime);

@override
String toString() {
  return 'PoolStats(hashrate: $hashrate, connectedMiners: $connectedMiners, activeWorkers: $activeWorkers, blocksFound: $blocksFound, blocksConfirmed: $blocksConfirmed, totalPaid: $totalPaid, sharesAccepted: $sharesAccepted, sharesRejected: $sharesRejected, currentDaaScore: $currentDaaScore, nodeConnected: $nodeConnected, nodeSynced: $nodeSynced, uptime: $uptime)';
}


}

/// @nodoc
abstract mixin class _$PoolStatsCopyWith<$Res> implements $PoolStatsCopyWith<$Res> {
  factory _$PoolStatsCopyWith(_PoolStats value, $Res Function(_PoolStats) _then) = __$PoolStatsCopyWithImpl;
@override @useResult
$Res call({
 double hashrate, int connectedMiners, int activeWorkers, int blocksFound, int blocksConfirmed, String totalPaid, int sharesAccepted, int sharesRejected, String? currentDaaScore, bool nodeConnected, bool nodeSynced, int uptime
});




}
/// @nodoc
class __$PoolStatsCopyWithImpl<$Res>
    implements _$PoolStatsCopyWith<$Res> {
  __$PoolStatsCopyWithImpl(this._self, this._then);

  final _PoolStats _self;
  final $Res Function(_PoolStats) _then;

/// Create a copy of PoolStats
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? hashrate = null,Object? connectedMiners = null,Object? activeWorkers = null,Object? blocksFound = null,Object? blocksConfirmed = null,Object? totalPaid = null,Object? sharesAccepted = null,Object? sharesRejected = null,Object? currentDaaScore = freezed,Object? nodeConnected = null,Object? nodeSynced = null,Object? uptime = null,}) {
  return _then(_PoolStats(
hashrate: null == hashrate ? _self.hashrate : hashrate // ignore: cast_nullable_to_non_nullable
as double,connectedMiners: null == connectedMiners ? _self.connectedMiners : connectedMiners // ignore: cast_nullable_to_non_nullable
as int,activeWorkers: null == activeWorkers ? _self.activeWorkers : activeWorkers // ignore: cast_nullable_to_non_nullable
as int,blocksFound: null == blocksFound ? _self.blocksFound : blocksFound // ignore: cast_nullable_to_non_nullable
as int,blocksConfirmed: null == blocksConfirmed ? _self.blocksConfirmed : blocksConfirmed // ignore: cast_nullable_to_non_nullable
as int,totalPaid: null == totalPaid ? _self.totalPaid : totalPaid // ignore: cast_nullable_to_non_nullable
as String,sharesAccepted: null == sharesAccepted ? _self.sharesAccepted : sharesAccepted // ignore: cast_nullable_to_non_nullable
as int,sharesRejected: null == sharesRejected ? _self.sharesRejected : sharesRejected // ignore: cast_nullable_to_non_nullable
as int,currentDaaScore: freezed == currentDaaScore ? _self.currentDaaScore : currentDaaScore // ignore: cast_nullable_to_non_nullable
as String?,nodeConnected: null == nodeConnected ? _self.nodeConnected : nodeConnected // ignore: cast_nullable_to_non_nullable
as bool,nodeSynced: null == nodeSynced ? _self.nodeSynced : nodeSynced // ignore: cast_nullable_to_non_nullable
as bool,uptime: null == uptime ? _self.uptime : uptime // ignore: cast_nullable_to_non_nullable
as int,
  ));
}


}

// dart format on
