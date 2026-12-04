// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'hashrate_history.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$HashrateHistory {

 String get address; String get period; String get resolution; List<HashrateDataPoint> get dataPoints;
/// Create a copy of HashrateHistory
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$HashrateHistoryCopyWith<HashrateHistory> get copyWith => _$HashrateHistoryCopyWithImpl<HashrateHistory>(this as HashrateHistory, _$identity);

  /// Serializes this HashrateHistory to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is HashrateHistory&&(identical(other.address, address) || other.address == address)&&(identical(other.period, period) || other.period == period)&&(identical(other.resolution, resolution) || other.resolution == resolution)&&const DeepCollectionEquality().equals(other.dataPoints, dataPoints));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,address,period,resolution,const DeepCollectionEquality().hash(dataPoints));

@override
String toString() {
  return 'HashrateHistory(address: $address, period: $period, resolution: $resolution, dataPoints: $dataPoints)';
}


}

/// @nodoc
abstract mixin class $HashrateHistoryCopyWith<$Res>  {
  factory $HashrateHistoryCopyWith(HashrateHistory value, $Res Function(HashrateHistory) _then) = _$HashrateHistoryCopyWithImpl;
@useResult
$Res call({
 String address, String period, String resolution, List<HashrateDataPoint> dataPoints
});




}
/// @nodoc
class _$HashrateHistoryCopyWithImpl<$Res>
    implements $HashrateHistoryCopyWith<$Res> {
  _$HashrateHistoryCopyWithImpl(this._self, this._then);

  final HashrateHistory _self;
  final $Res Function(HashrateHistory) _then;

/// Create a copy of HashrateHistory
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? address = null,Object? period = null,Object? resolution = null,Object? dataPoints = null,}) {
  return _then(_self.copyWith(
address: null == address ? _self.address : address // ignore: cast_nullable_to_non_nullable
as String,period: null == period ? _self.period : period // ignore: cast_nullable_to_non_nullable
as String,resolution: null == resolution ? _self.resolution : resolution // ignore: cast_nullable_to_non_nullable
as String,dataPoints: null == dataPoints ? _self.dataPoints : dataPoints // ignore: cast_nullable_to_non_nullable
as List<HashrateDataPoint>,
  ));
}

}


/// Adds pattern-matching-related methods to [HashrateHistory].
extension HashrateHistoryPatterns on HashrateHistory {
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

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _HashrateHistory value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _HashrateHistory() when $default != null:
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

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _HashrateHistory value)  $default,){
final _that = this;
switch (_that) {
case _HashrateHistory():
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

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _HashrateHistory value)?  $default,){
final _that = this;
switch (_that) {
case _HashrateHistory() when $default != null:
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

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String address,  String period,  String resolution,  List<HashrateDataPoint> dataPoints)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _HashrateHistory() when $default != null:
return $default(_that.address,_that.period,_that.resolution,_that.dataPoints);case _:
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

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String address,  String period,  String resolution,  List<HashrateDataPoint> dataPoints)  $default,) {final _that = this;
switch (_that) {
case _HashrateHistory():
return $default(_that.address,_that.period,_that.resolution,_that.dataPoints);}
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

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String address,  String period,  String resolution,  List<HashrateDataPoint> dataPoints)?  $default,) {final _that = this;
switch (_that) {
case _HashrateHistory() when $default != null:
return $default(_that.address,_that.period,_that.resolution,_that.dataPoints);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _HashrateHistory extends HashrateHistory {
  const _HashrateHistory({required this.address, required this.period, required this.resolution, required final  List<HashrateDataPoint> dataPoints}): _dataPoints = dataPoints,super._();
  factory _HashrateHistory.fromJson(Map<String, dynamic> json) => _$HashrateHistoryFromJson(json);

@override final  String address;
@override final  String period;
@override final  String resolution;
 final  List<HashrateDataPoint> _dataPoints;
@override List<HashrateDataPoint> get dataPoints {
  if (_dataPoints is EqualUnmodifiableListView) return _dataPoints;
  // ignore: implicit_dynamic_type
  return EqualUnmodifiableListView(_dataPoints);
}


/// Create a copy of HashrateHistory
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$HashrateHistoryCopyWith<_HashrateHistory> get copyWith => __$HashrateHistoryCopyWithImpl<_HashrateHistory>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$HashrateHistoryToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _HashrateHistory&&(identical(other.address, address) || other.address == address)&&(identical(other.period, period) || other.period == period)&&(identical(other.resolution, resolution) || other.resolution == resolution)&&const DeepCollectionEquality().equals(other._dataPoints, _dataPoints));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,address,period,resolution,const DeepCollectionEquality().hash(_dataPoints));

@override
String toString() {
  return 'HashrateHistory(address: $address, period: $period, resolution: $resolution, dataPoints: $dataPoints)';
}


}

/// @nodoc
abstract mixin class _$HashrateHistoryCopyWith<$Res> implements $HashrateHistoryCopyWith<$Res> {
  factory _$HashrateHistoryCopyWith(_HashrateHistory value, $Res Function(_HashrateHistory) _then) = __$HashrateHistoryCopyWithImpl;
@override @useResult
$Res call({
 String address, String period, String resolution, List<HashrateDataPoint> dataPoints
});




}
/// @nodoc
class __$HashrateHistoryCopyWithImpl<$Res>
    implements _$HashrateHistoryCopyWith<$Res> {
  __$HashrateHistoryCopyWithImpl(this._self, this._then);

  final _HashrateHistory _self;
  final $Res Function(_HashrateHistory) _then;

/// Create a copy of HashrateHistory
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? address = null,Object? period = null,Object? resolution = null,Object? dataPoints = null,}) {
  return _then(_HashrateHistory(
address: null == address ? _self.address : address // ignore: cast_nullable_to_non_nullable
as String,period: null == period ? _self.period : period // ignore: cast_nullable_to_non_nullable
as String,resolution: null == resolution ? _self.resolution : resolution // ignore: cast_nullable_to_non_nullable
as String,dataPoints: null == dataPoints ? _self._dataPoints : dataPoints // ignore: cast_nullable_to_non_nullable
as List<HashrateDataPoint>,
  ));
}


}


/// @nodoc
mixin _$HashrateDataPoint {

 String get timestamp; double get hashrate; int get sharesCount;
/// Create a copy of HashrateDataPoint
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$HashrateDataPointCopyWith<HashrateDataPoint> get copyWith => _$HashrateDataPointCopyWithImpl<HashrateDataPoint>(this as HashrateDataPoint, _$identity);

  /// Serializes this HashrateDataPoint to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is HashrateDataPoint&&(identical(other.timestamp, timestamp) || other.timestamp == timestamp)&&(identical(other.hashrate, hashrate) || other.hashrate == hashrate)&&(identical(other.sharesCount, sharesCount) || other.sharesCount == sharesCount));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,timestamp,hashrate,sharesCount);

@override
String toString() {
  return 'HashrateDataPoint(timestamp: $timestamp, hashrate: $hashrate, sharesCount: $sharesCount)';
}


}

/// @nodoc
abstract mixin class $HashrateDataPointCopyWith<$Res>  {
  factory $HashrateDataPointCopyWith(HashrateDataPoint value, $Res Function(HashrateDataPoint) _then) = _$HashrateDataPointCopyWithImpl;
@useResult
$Res call({
 String timestamp, double hashrate, int sharesCount
});




}
/// @nodoc
class _$HashrateDataPointCopyWithImpl<$Res>
    implements $HashrateDataPointCopyWith<$Res> {
  _$HashrateDataPointCopyWithImpl(this._self, this._then);

  final HashrateDataPoint _self;
  final $Res Function(HashrateDataPoint) _then;

/// Create a copy of HashrateDataPoint
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? timestamp = null,Object? hashrate = null,Object? sharesCount = null,}) {
  return _then(_self.copyWith(
timestamp: null == timestamp ? _self.timestamp : timestamp // ignore: cast_nullable_to_non_nullable
as String,hashrate: null == hashrate ? _self.hashrate : hashrate // ignore: cast_nullable_to_non_nullable
as double,sharesCount: null == sharesCount ? _self.sharesCount : sharesCount // ignore: cast_nullable_to_non_nullable
as int,
  ));
}

}


/// Adds pattern-matching-related methods to [HashrateDataPoint].
extension HashrateDataPointPatterns on HashrateDataPoint {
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

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _HashrateDataPoint value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _HashrateDataPoint() when $default != null:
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

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _HashrateDataPoint value)  $default,){
final _that = this;
switch (_that) {
case _HashrateDataPoint():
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

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _HashrateDataPoint value)?  $default,){
final _that = this;
switch (_that) {
case _HashrateDataPoint() when $default != null:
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

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String timestamp,  double hashrate,  int sharesCount)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _HashrateDataPoint() when $default != null:
return $default(_that.timestamp,_that.hashrate,_that.sharesCount);case _:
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

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String timestamp,  double hashrate,  int sharesCount)  $default,) {final _that = this;
switch (_that) {
case _HashrateDataPoint():
return $default(_that.timestamp,_that.hashrate,_that.sharesCount);}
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

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String timestamp,  double hashrate,  int sharesCount)?  $default,) {final _that = this;
switch (_that) {
case _HashrateDataPoint() when $default != null:
return $default(_that.timestamp,_that.hashrate,_that.sharesCount);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _HashrateDataPoint implements HashrateDataPoint {
  const _HashrateDataPoint({required this.timestamp, required this.hashrate, required this.sharesCount});
  factory _HashrateDataPoint.fromJson(Map<String, dynamic> json) => _$HashrateDataPointFromJson(json);

@override final  String timestamp;
@override final  double hashrate;
@override final  int sharesCount;

/// Create a copy of HashrateDataPoint
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$HashrateDataPointCopyWith<_HashrateDataPoint> get copyWith => __$HashrateDataPointCopyWithImpl<_HashrateDataPoint>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$HashrateDataPointToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _HashrateDataPoint&&(identical(other.timestamp, timestamp) || other.timestamp == timestamp)&&(identical(other.hashrate, hashrate) || other.hashrate == hashrate)&&(identical(other.sharesCount, sharesCount) || other.sharesCount == sharesCount));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,timestamp,hashrate,sharesCount);

@override
String toString() {
  return 'HashrateDataPoint(timestamp: $timestamp, hashrate: $hashrate, sharesCount: $sharesCount)';
}


}

/// @nodoc
abstract mixin class _$HashrateDataPointCopyWith<$Res> implements $HashrateDataPointCopyWith<$Res> {
  factory _$HashrateDataPointCopyWith(_HashrateDataPoint value, $Res Function(_HashrateDataPoint) _then) = __$HashrateDataPointCopyWithImpl;
@override @useResult
$Res call({
 String timestamp, double hashrate, int sharesCount
});




}
/// @nodoc
class __$HashrateDataPointCopyWithImpl<$Res>
    implements _$HashrateDataPointCopyWith<$Res> {
  __$HashrateDataPointCopyWithImpl(this._self, this._then);

  final _HashrateDataPoint _self;
  final $Res Function(_HashrateDataPoint) _then;

/// Create a copy of HashrateDataPoint
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? timestamp = null,Object? hashrate = null,Object? sharesCount = null,}) {
  return _then(_HashrateDataPoint(
timestamp: null == timestamp ? _self.timestamp : timestamp // ignore: cast_nullable_to_non_nullable
as String,hashrate: null == hashrate ? _self.hashrate : hashrate // ignore: cast_nullable_to_non_nullable
as double,sharesCount: null == sharesCount ? _self.sharesCount : sharesCount // ignore: cast_nullable_to_non_nullable
as int,
  ));
}


}

// dart format on
